/**
 * TakvinGenesisAI — SafeBehaviorVm (SoA on Float32Array)
 * - ZERO eval / Function / dynamic code execution
 * - ZERO per-frame/per-step allocations inside `stepZeroAlloc`
 * - 64 active LOD agents, 4 needs (hunger, safety, comfort, curiosity)
 * - 2 conditional IF-THEN rules per agent
 * - Elitism + Diversity Lock evolution
 */

import { clampFinite, type DeterministicPrng } from './prngAndSecurity';
import {
  MAX_AGENTS_LOD,
  SPATIAL_GRID_SIZE,
  type SerializedVmState,
} from './types';

export const VM_ACTION_COUNT = 6 as const;
export const VM_SENSOR_COUNT = 6 as const;
export const VM_OP_COUNT = 3 as const; // 0: <, 1: >=, 2: >
export const VM_SCHOOL_COUNT = 4 as const;
const RULE_BUCKET_COUNT = 16;

export interface VmEvolveOptions {
  readonly elitismCount?: number;
  readonly mutationRate?: number;
  readonly minDiversityTarget?: number;
  readonly targetSchoolIndex?: number;
}

export class SafeBehaviorVm {
  public readonly capacity = MAX_AGENTS_LOD;

  // Structure-of-Arrays (SoA) — all pre-allocated once
  public readonly hunger = new Float32Array(MAX_AGENTS_LOD);
  public readonly safety = new Float32Array(MAX_AGENTS_LOD);
  public readonly comfort = new Float32Array(MAX_AGENTS_LOD);
  public readonly curiosity = new Float32Array(MAX_AGENTS_LOD);
  public readonly energy = new Float32Array(MAX_AGENTS_LOD);

  public readonly posX = new Float32Array(MAX_AGENTS_LOD);
  public readonly posY = new Float32Array(MAX_AGENTS_LOD);
  public readonly fitness = new Float32Array(MAX_AGENTS_LOD);
  public readonly lastAction = new Uint8Array(MAX_AGENTS_LOD);
  public readonly defaultAction = new Uint8Array(MAX_AGENTS_LOD);

  // Rule 0 (IF sensor[idx] op threshold THEN action with weight)
  public readonly rule0Sensor = new Uint8Array(MAX_AGENTS_LOD);
  public readonly rule0Op = new Uint8Array(MAX_AGENTS_LOD);
  public readonly rule0Threshold = new Float32Array(MAX_AGENTS_LOD);
  public readonly rule0Action = new Uint8Array(MAX_AGENTS_LOD);
  public readonly rule0Weight = new Float32Array(MAX_AGENTS_LOD);

  // Rule 1 (ELSE IF sensor[idx] op threshold THEN action with weight)
  public readonly rule1Sensor = new Uint8Array(MAX_AGENTS_LOD);
  public readonly rule1Op = new Uint8Array(MAX_AGENTS_LOD);
  public readonly rule1Threshold = new Float32Array(MAX_AGENTS_LOD);
  public readonly rule1Action = new Uint8Array(MAX_AGENTS_LOD);
  public readonly rule1Weight = new Float32Array(MAX_AGENTS_LOD);

  // Cosmic school bias per agent (flat 64 * 4)
  public readonly schoolBias = new Float32Array(MAX_AGENTS_LOD * VM_SCHOOL_COUNT);

  // Pre-allocated scratch buffers for zero-allocation evolution & diversity math
  private readonly sortIndices = new Int32Array(MAX_AGENTS_LOD);
  private readonly actionHistogram = new Uint16Array(VM_ACTION_COUNT);
  private readonly schoolHistogram = new Uint16Array(VM_SCHOOL_COUNT);
  private readonly ruleBucketHistogram = new Uint16Array(RULE_BUCKET_COUNT);

  private readonly tmpDefaultAction = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR0Sensor = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR0Op = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR0Threshold = new Float32Array(MAX_AGENTS_LOD);
  private readonly tmpR0Action = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR0Weight = new Float32Array(MAX_AGENTS_LOD);
  private readonly tmpR1Sensor = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR1Op = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR1Threshold = new Float32Array(MAX_AGENTS_LOD);
  private readonly tmpR1Action = new Uint8Array(MAX_AGENTS_LOD);
  private readonly tmpR1Weight = new Float32Array(MAX_AGENTS_LOD);
  private readonly tmpSchoolBias = new Float32Array(MAX_AGENTS_LOD * VM_SCHOOL_COUNT);

  private generation = 0;
  private diversityScore = 1;
  private bestFitness = 0;
  private activeAgentCount: number = MAX_AGENTS_LOD;

  constructor(prng?: DeterministicPrng) {
    if (prng) {
      this.resetRandom(prng);
    }
  }

  public getGeneration(): number {
    return this.generation;
  }

  public getDiversityScore(): number {
    return this.diversityScore;
  }

  public getBestFitness(): number {
    return this.bestFitness;
  }

  public getActiveAgentCount(): number {
    return this.activeAgentCount;
  }

  /**
   * Deterministically initializes all 64 agents and their 2 conditional rules.
   */
  public resetRandom(prng: DeterministicPrng): void {
    this.generation = 0;
    this.bestFitness = 0;
    this.activeAgentCount = MAX_AGENTS_LOD;

    for (let i = 0; i < MAX_AGENTS_LOD; i += 1) {
      this.hunger[i] = 0.55 + prng.next() * 0.35;
      this.safety[i] = 0.55 + prng.next() * 0.35;
      this.comfort[i] = 0.45 + prng.next() * 0.4;
      this.curiosity[i] = 0.25 + prng.next() * 0.6;
      this.energy[i] = 0.7 + prng.next() * 0.3;

      this.posX[i] = prng.next() * SPATIAL_GRID_SIZE;
      this.posY[i] = prng.next() * SPATIAL_GRID_SIZE;
      this.fitness[i] = 0;
      this.lastAction[i] = 0;
      this.defaultAction[i] = prng.nextInt(0, VM_ACTION_COUNT);

      this.rule0Sensor[i] = prng.nextInt(0, VM_SENSOR_COUNT);
      this.rule0Op[i] = prng.nextInt(0, VM_OP_COUNT);
      this.rule0Threshold[i] = 0.2 + prng.next() * 0.65;
      this.rule0Action[i] = prng.nextInt(0, VM_ACTION_COUNT);
      this.rule0Weight[i] = 0.25 + prng.next() * 0.75;

      this.rule1Sensor[i] = prng.nextInt(0, VM_SENSOR_COUNT);
      this.rule1Op[i] = prng.nextInt(0, VM_OP_COUNT);
      this.rule1Threshold[i] = 0.2 + prng.next() * 0.65;
      this.rule1Action[i] = prng.nextInt(0, VM_ACTION_COUNT);
      this.rule1Weight[i] = 0.25 + prng.next() * 0.75;

      const base = i * VM_SCHOOL_COUNT;
      for (let s = 0; s < VM_SCHOOL_COUNT; s += 1) {
        this.schoolBias[base + s] = 0.1 + prng.next() * 0.9;
      }
    }

    this.diversityScore = this.computeDiversityScore(MAX_AGENTS_LOD);
  }

  private evaluateCondition(sensorVal: number, op: number, threshold: number): boolean {
    if (op === 0) return sensorVal < threshold;
    if (op === 1) return sensorVal >= threshold;
    return sensorVal > threshold;
  }

  private readSensor(
    agentIdx: number,
    sensorId: number,
    economyHealth: number,
    threatLevel: number,
  ): number {
    switch (sensorId) {
      case 0:
        return this.hunger[agentIdx];
      case 1:
        return this.safety[agentIdx];
      case 2:
        return this.comfort[agentIdx];
      case 3:
        return this.curiosity[agentIdx];
      case 4:
        return economyHealth;
      default:
        return threatLevel;
    }
  }

  /**
   * Zero-Allocation simulation step across active LOD agents.
   * Contains NO `new`, NO object/array literals, NO closures, NO eval.
   */
  public stepZeroAlloc(
    dtSec: number,
    economyHealth: number,
    threatLevel: number,
    activeCount: number = MAX_AGENTS_LOD,
  ): void {
    const safeDt = dtSec > 0 && Number.isFinite(dtSec) ? (dtSec > 60 ? 60 : dtSec) : 0;
    if (safeDt === 0) return;

    const econ =
      Number.isFinite(economyHealth)
        ? economyHealth < 0
          ? 0
          : economyHealth > 1
            ? 1
            : economyHealth
        : 0.5;
    const threat =
      Number.isFinite(threatLevel)
        ? threatLevel < 0
          ? 0
          : threatLevel > 1
            ? 1
            : threatLevel
        : 0.1;

    let count = Math.floor(Number.isFinite(activeCount) ? activeCount : MAX_AGENTS_LOD);
    if (count < 1) count = 1;
    if (count > MAX_AGENTS_LOD) count = MAX_AGENTS_LOD;
    this.activeAgentCount = count;

    const decay = safeDt * 0.012;
    const gain = safeDt * 0.032;
    const moveScale = safeDt * 0.45;
    const gridMax = SPATIAL_GRID_SIZE;
    let best = 0;

    for (let i = 0; i < count; i += 1) {
      // Natural need drift
      let h = this.hunger[i] - decay * (1.2 - econ * 0.5);
      let s = this.safety[i] - decay * (0.6 + threat * 1.4);
      let c = this.comfort[i] - decay * 0.8;
      let q = this.curiosity[i] + decay * 0.5;
      let e = this.energy[i] - decay * 0.4;

      // Evaluate 2 safe conditional IF-THEN rules
      const r0Val = this.readSensor(i, this.rule0Sensor[i], econ, threat);
      let chosenAction = this.defaultAction[i];
      let actionWeight = 0.6;

      if (this.evaluateCondition(r0Val, this.rule0Op[i], this.rule0Threshold[i])) {
        chosenAction = this.rule0Action[i];
        actionWeight = this.rule0Weight[i];
      } else {
        const r1Val = this.readSensor(i, this.rule1Sensor[i], econ, threat);
        if (this.evaluateCondition(r1Val, this.rule1Op[i], this.rule1Threshold[i])) {
          chosenAction = this.rule1Action[i];
          actionWeight = this.rule1Weight[i];
        }
      }

      if (chosenAction >= VM_ACTION_COUNT) chosenAction = 0;
      this.lastAction[i] = chosenAction;

      let px = this.posX[i];
      let py = this.posY[i];
      const effGain = gain * (0.5 + actionWeight * 0.7);

      // Apply action effects deterministically
      if (chosenAction === 0) {
        // Rest / recover
        e += effGain * 1.1;
        c += effGain * 0.4;
      } else if (chosenAction === 1) {
        // Forage / produce
        h += effGain * (0.7 + econ * 0.8);
        e -= decay * 0.5;
        px += moveScale * 0.6;
      } else if (chosenAction === 2) {
        // Guard / shelter
        s += effGain * 1.25;
        c += effGain * 0.2;
        py -= moveScale * 0.4;
      } else if (chosenAction === 3) {
        // Socialize / trade
        c += effGain * 1.0;
        h += effGain * 0.25;
        px -= moveScale * 0.5;
      } else if (chosenAction === 4) {
        // Explore / study
        q += effGain * 0.8;
        c += effGain * 0.35;
        px += moveScale * (i % 2 === 0 ? 1 : -1);
        py += moveScale * (i % 3 === 0 ? 1 : -1);
      } else {
        // Adapt / balance
        h += effGain * 0.35;
        s += effGain * 0.35;
        c += effGain * 0.35;
        e += effGain * 0.25;
        q -= effGain * 0.2;
      }

      // Clamp needs to [0, 1] without allocating
      this.hunger[i] = h < 0 ? 0 : h > 1 ? 1 : h;
      this.safety[i] = s < 0 ? 0 : s > 1 ? 1 : s;
      this.comfort[i] = c < 0 ? 0 : c > 1 ? 1 : c;
      this.curiosity[i] = q < 0 ? 0 : q > 1 ? 1 : q;
      this.energy[i] = e < 0 ? 0 : e > 1 ? 1 : e;

      // Wrap positions into [0, 32)
      if (px < 0) px += gridMax;
      else if (px >= gridMax) px -= gridMax;
      if (py < 0) py += gridMax;
      else if (py >= gridMax) py -= gridMax;
      this.posX[i] = px;
      this.posY[i] = py;

      // Composite fitness
      const wellbeing =
        this.hunger[i] * 0.3 +
        this.safety[i] * 0.28 +
        this.comfort[i] * 0.22 +
        this.energy[i] * 0.12 +
        this.curiosity[i] * 0.08;
      const nextFit = this.fitness[i] * 0.85 + wellbeing * 0.15;
      this.fitness[i] = nextFit;
      if (nextFit > best) best = nextFit;
    }

    this.bestFitness = best;
  }

  /**
   * Computes normalized diversity score in [0, 1] combining action distribution,
   * cosmic school spread, and rule-pattern spread. Zero allocation.
   */
  public computeDiversityScore(count: number = this.activeAgentCount): number {
    let n = Math.floor(Number.isFinite(count) ? count : MAX_AGENTS_LOD);
    if (n < 1) n = 1;
    if (n > MAX_AGENTS_LOD) n = MAX_AGENTS_LOD;

    this.actionHistogram.fill(0);
    this.schoolHistogram.fill(0);
    this.ruleBucketHistogram.fill(0);

    for (let i = 0; i < n; i += 1) {
      const act = this.defaultAction[i] % VM_ACTION_COUNT;
      this.actionHistogram[act] += 1;

      const base = i * VM_SCHOOL_COUNT;
      let maxSchool = 0;
      let maxVal = this.schoolBias[base];
      for (let s = 1; s < VM_SCHOOL_COUNT; s += 1) {
        const v = this.schoolBias[base + s];
        if (v > maxVal) {
          maxVal = v;
          maxSchool = s;
        }
      }
      this.schoolHistogram[maxSchool] += 1;

      const bucket = ((this.rule0Sensor[i] * 3 + this.rule0Action[i] * 5 + this.rule1Action[i] * 7) & 15);
      this.ruleBucketHistogram[bucket] += 1;
    }

    const invN = 1 / n;

    // Shannon entropy normalized to [0, 1]
    let hAct = 0;
    for (let i = 0; i < VM_ACTION_COUNT; i += 1) {
      const p = this.actionHistogram[i] * invN;
      if (p > 0) hAct -= p * Math.log(p);
    }
    const normAct = hAct / Math.log(VM_ACTION_COUNT);

    let hSchool = 0;
    for (let i = 0; i < VM_SCHOOL_COUNT; i += 1) {
      const p = this.schoolHistogram[i] * invN;
      if (p > 0) hSchool -= p * Math.log(p);
    }
    const normSchool = hSchool / Math.log(VM_SCHOOL_COUNT);

    let uniqueBuckets = 0;
    for (let i = 0; i < RULE_BUCKET_COUNT; i += 1) {
      if (this.ruleBucketHistogram[i] > 0) uniqueBuckets += 1;
    }
    const maxPossibleBuckets = n < RULE_BUCKET_COUNT ? n : RULE_BUCKET_COUNT;
    const normRules = uniqueBuckets / maxPossibleBuckets;

    const score = normAct * 0.35 + normSchool * 0.3 + normRules * 0.35;
    return clampFinite(score, 0, 1, 0.5);
  }

  /**
   * Evolves the population with Elitism + Crossover + Mutation + Diversity Lock.
   */
  public evolveGeneration(prng: DeterministicPrng, options?: VmEvolveOptions): number {
    const elitismCount = Math.floor(
      clampFinite(options?.elitismCount, 1, MAX_AGENTS_LOD / 2, 8),
    );
    const mutationRate = clampFinite(options?.mutationRate, 0.01, 0.9, 0.18);
    const minDiversityTarget = clampFinite(options?.minDiversityTarget, 0.1, 0.9, 0.35);
    const targetSchoolIndex =
      options?.targetSchoolIndex !== undefined &&
      options.targetSchoolIndex >= 0 &&
      options.targetSchoolIndex < VM_SCHOOL_COUNT
        ? Math.floor(options.targetSchoolIndex)
        : -1;

    // Insertion sort indices by descending fitness (allocation-free, 64 items)
    for (let i = 0; i < MAX_AGENTS_LOD; i += 1) {
      this.sortIndices[i] = i;
    }
    for (let i = 1; i < MAX_AGENTS_LOD; i += 1) {
      const key = this.sortIndices[i];
      const keyFit = this.fitness[key];
      let j = i - 1;
      while (j >= 0 && this.fitness[this.sortIndices[j]] < keyFit) {
        this.sortIndices[j + 1] = this.sortIndices[j];
        j -= 1;
      }
      this.sortIndices[j + 1] = key;
    }

    // 1. Copy elites untouched into slot 0..elitismCount-1
    for (let e = 0; e < elitismCount; e += 1) {
      const src = this.sortIndices[e];
      this.tmpDefaultAction[e] = this.defaultAction[src];
      this.tmpR0Sensor[e] = this.rule0Sensor[src];
      this.tmpR0Op[e] = this.rule0Op[src];
      this.tmpR0Threshold[e] = this.rule0Threshold[src];
      this.tmpR0Action[e] = this.rule0Action[src];
      this.tmpR0Weight[e] = this.rule0Weight[src];
      this.tmpR1Sensor[e] = this.rule1Sensor[src];
      this.tmpR1Op[e] = this.rule1Op[src];
      this.tmpR1Threshold[e] = this.rule1Threshold[src];
      this.tmpR1Action[e] = this.rule1Action[src];
      this.tmpR1Weight[e] = this.rule1Weight[src];
      const dstBase = e * VM_SCHOOL_COUNT;
      const srcBase = src * VM_SCHOOL_COUNT;
      for (let s = 0; s < VM_SCHOOL_COUNT; s += 1) {
        this.tmpSchoolBias[dstBase + s] = this.schoolBias[srcBase + s];
      }
    }

    // 2. Crossover + mutation from top half for remaining slots
    const parentPoolSize = Math.max(elitismCount, Math.floor(MAX_AGENTS_LOD / 2));
    for (let i = elitismCount; i < MAX_AGENTS_LOD; i += 1) {
      const pA = this.sortIndices[prng.nextInt(0, parentPoolSize)];
      const pB = this.sortIndices[prng.nextInt(0, parentPoolSize)];

      this.tmpDefaultAction[i] =
        prng.next() < mutationRate
          ? prng.nextInt(0, VM_ACTION_COUNT)
          : prng.next() < 0.5
            ? this.defaultAction[pA]
            : this.defaultAction[pB];

      this.tmpR0Sensor[i] =
        prng.next() < mutationRate
          ? prng.nextInt(0, VM_SENSOR_COUNT)
          : this.rule0Sensor[pA];
      this.tmpR0Op[i] =
        prng.next() < mutationRate ? prng.nextInt(0, VM_OP_COUNT) : this.rule0Op[pA];
      this.tmpR0Threshold[i] = clampFinite(
        this.rule0Threshold[pA] + (prng.next() < mutationRate ? (prng.next() - 0.5) * 0.28 : 0),
        0.05,
        0.95,
        0.5,
      );
      this.tmpR0Action[i] =
        prng.next() < mutationRate ? prng.nextInt(0, VM_ACTION_COUNT) : this.rule0Action[pA];
      this.tmpR0Weight[i] = clampFinite(
        this.rule0Weight[pA] + (prng.next() < mutationRate ? (prng.next() - 0.5) * 0.25 : 0),
        0.1,
        1.0,
        0.5,
      );

      this.tmpR1Sensor[i] =
        prng.next() < mutationRate
          ? prng.nextInt(0, VM_SENSOR_COUNT)
          : this.rule1Sensor[pB];
      this.tmpR1Op[i] =
        prng.next() < mutationRate ? prng.nextInt(0, VM_OP_COUNT) : this.rule1Op[pB];
      this.tmpR1Threshold[i] = clampFinite(
        this.rule1Threshold[pB] + (prng.next() < mutationRate ? (prng.next() - 0.5) * 0.28 : 0),
        0.05,
        0.95,
        0.5,
      );
      this.tmpR1Action[i] =
        prng.next() < mutationRate ? prng.nextInt(0, VM_ACTION_COUNT) : this.rule1Action[pB];
      this.tmpR1Weight[i] = clampFinite(
        this.rule1Weight[pB] + (prng.next() < mutationRate ? (prng.next() - 0.5) * 0.25 : 0),
        0.1,
        1.0,
        0.5,
      );

      const dstBase = i * VM_SCHOOL_COUNT;
      const baseA = pA * VM_SCHOOL_COUNT;
      const baseB = pB * VM_SCHOOL_COUNT;
      for (let s = 0; s < VM_SCHOOL_COUNT; s += 1) {
        let val = prng.next() < 0.5 ? this.schoolBias[baseA + s] : this.schoolBias[baseB + s];
        if (s === targetSchoolIndex) {
          val += 0.04;
        }
        if (prng.next() < mutationRate) {
          val += (prng.next() - 0.5) * 0.22;
        }
        this.tmpSchoolBias[dstBase + s] = clampFinite(val, 0.05, 1.0, 0.5);
      }
    }

    // 3. Commit buffers back into active SoA arrays
    this.defaultAction.set(this.tmpDefaultAction);
    this.rule0Sensor.set(this.tmpR0Sensor);
    this.rule0Op.set(this.tmpR0Op);
    this.rule0Threshold.set(this.tmpR0Threshold);
    this.rule0Action.set(this.tmpR0Action);
    this.rule0Weight.set(this.tmpR0Weight);
    this.rule1Sensor.set(this.tmpR1Sensor);
    this.rule1Op.set(this.tmpR1Op);
    this.rule1Threshold.set(this.tmpR1Threshold);
    this.rule1Action.set(this.tmpR1Action);
    this.rule1Weight.set(this.tmpR1Weight);
    this.schoolBias.set(this.tmpSchoolBias);

    // 4. Diversity Lock: if genome collapsed below threshold, diversify the bottom tail
    let diversity = this.computeDiversityScore(MAX_AGENTS_LOD);
    if (diversity < minDiversityTarget) {
      const diversifyStart = Math.max(elitismCount, Math.floor(MAX_AGENTS_LOD * 0.6));
      for (let i = diversifyStart; i < MAX_AGENTS_LOD; i += 1) {
        this.defaultAction[i] = i % VM_ACTION_COUNT;
        this.rule0Sensor[i] = (i + this.generation) % VM_SENSOR_COUNT;
        this.rule0Op[i] = (i + 1) % VM_OP_COUNT;
        this.rule0Action[i] = (i * 2 + 1) % VM_ACTION_COUNT;
        this.rule1Sensor[i] = (i + 2) % VM_SENSOR_COUNT;
        this.rule1Action[i] = (i * 3 + 2) % VM_ACTION_COUNT;
        const dominantSlot = i % VM_SCHOOL_COUNT;
        const base = i * VM_SCHOOL_COUNT;
        for (let s = 0; s < VM_SCHOOL_COUNT; s += 1) {
          this.schoolBias[base + s] = s === dominantSlot ? 0.92 : 0.12 + prng.next() * 0.25;
        }
      }
      diversity = this.computeDiversityScore(MAX_AGENTS_LOD);
    }

    this.generation += 1;
    this.diversityScore = diversity;
    return this.generation;
  }

  public getAverageSchoolBias(out?: Float32Array): Float32Array {
    const target = out && out.length >= VM_SCHOOL_COUNT ? out : new Float32Array(VM_SCHOOL_COUNT);
    target.fill(0);
    for (let i = 0; i < MAX_AGENTS_LOD; i += 1) {
      const base = i * VM_SCHOOL_COUNT;
      target[0] += this.schoolBias[base];
      target[1] += this.schoolBias[base + 1];
      target[2] += this.schoolBias[base + 2];
      target[3] += this.schoolBias[base + 3];
    }
    const inv = 1 / MAX_AGENTS_LOD;
    target[0] *= inv;
    target[1] *= inv;
    target[2] *= inv;
    target[3] *= inv;
    return target;
  }

  public exportState(): SerializedVmState {
    const round3 = (arr: Float32Array): number[] => {
      const out = new Array<number>(arr.length);
      for (let i = 0; i < arr.length; i += 1) {
        out[i] = Math.round(clampFinite(arr[i], -1000, 1000, 0) * 1000) / 1000;
      }
      return out;
    };
    return {
      generation: this.generation,
      diversityScore: Math.round(this.diversityScore * 10000) / 10000,
      bestFitness: Math.round(this.bestFitness * 10000) / 10000,
      activeAgentCount: this.activeAgentCount,
      hunger: round3(this.hunger),
      safety: round3(this.safety),
      comfort: round3(this.comfort),
      curiosity: round3(this.curiosity),
      energy: round3(this.energy),
      posX: round3(this.posX),
      posY: round3(this.posY),
      fitness: round3(this.fitness),
      defaultAction: Array.from(this.defaultAction),
      rule0Sensor: Array.from(this.rule0Sensor),
      rule0Op: Array.from(this.rule0Op),
      rule0Threshold: round3(this.rule0Threshold),
      rule0Action: Array.from(this.rule0Action),
      rule0Weight: round3(this.rule0Weight),
      rule1Sensor: Array.from(this.rule1Sensor),
      rule1Op: Array.from(this.rule1Op),
      rule1Threshold: round3(this.rule1Threshold),
      rule1Action: Array.from(this.rule1Action),
      rule1Weight: round3(this.rule1Weight),
      schoolBias: round3(this.schoolBias),
    };
  }

  public importState(state: SerializedVmState, fallbackPrng?: DeterministicPrng): void {
    if (!state || typeof state !== 'object') {
      if (fallbackPrng) this.resetRandom(fallbackPrng);
      return;
    }

    const loadF32 = (target: Float32Array, src: unknown, min: number, max: number, def: number) => {
      const arr = Array.isArray(src) ? src : [];
      for (let i = 0; i < target.length; i += 1) {
        target[i] = clampFinite(arr[i], min, max, def);
      }
    };
    const loadU8 = (target: Uint8Array, src: unknown, maxExclusive: number) => {
      const arr = Array.isArray(src) ? src : [];
      for (let i = 0; i < target.length; i += 1) {
        const raw = typeof arr[i] === 'number' && Number.isFinite(arr[i]) ? Math.floor(arr[i]) : 0;
        target[i] = ((raw % maxExclusive) + maxExclusive) % maxExclusive;
      }
    };

    loadF32(this.hunger, state.hunger, 0, 1, 0.6);
    loadF32(this.safety, state.safety, 0, 1, 0.6);
    loadF32(this.comfort, state.comfort, 0, 1, 0.6);
    loadF32(this.curiosity, state.curiosity, 0, 1, 0.4);
    loadF32(this.energy, state.energy, 0, 1, 0.8);
    loadF32(this.posX, state.posX, 0, SPATIAL_GRID_SIZE, 16);
    loadF32(this.posY, state.posY, 0, SPATIAL_GRID_SIZE, 16);
    loadF32(this.fitness, state.fitness, 0, 1, 0);

    loadU8(this.defaultAction, state.defaultAction, VM_ACTION_COUNT);
    loadU8(this.rule0Sensor, state.rule0Sensor, VM_SENSOR_COUNT);
    loadU8(this.rule0Op, state.rule0Op, VM_OP_COUNT);
    loadF32(this.rule0Threshold, state.rule0Threshold, 0.05, 0.95, 0.5);
    loadU8(this.rule0Action, state.rule0Action, VM_ACTION_COUNT);
    loadF32(this.rule0Weight, state.rule0Weight, 0.1, 1.0, 0.5);

    loadU8(this.rule1Sensor, state.rule1Sensor, VM_SENSOR_COUNT);
    loadU8(this.rule1Op, state.rule1Op, VM_OP_COUNT);
    loadF32(this.rule1Threshold, state.rule1Threshold, 0.05, 0.95, 0.5);
    loadU8(this.rule1Action, state.rule1Action, VM_ACTION_COUNT);
    loadF32(this.rule1Weight, state.rule1Weight, 0.1, 1.0, 0.5);

    loadF32(this.schoolBias, state.schoolBias, 0.05, 1.0, 0.5);

    this.generation = Math.max(0, Math.floor(clampFinite(state.generation, 0, 1_000_000, 0)));
    this.activeAgentCount = Math.floor(
      clampFinite(state.activeAgentCount, 1, MAX_AGENTS_LOD, MAX_AGENTS_LOD),
    );
    this.bestFitness = clampFinite(state.bestFitness, 0, 1, 0);
    this.diversityScore = this.computeDiversityScore(MAX_AGENTS_LOD);
  }
}
