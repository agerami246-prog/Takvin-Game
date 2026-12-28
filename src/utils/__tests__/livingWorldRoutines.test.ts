import { describe, expect, it } from 'vitest';
import {
  computeCitizenAnimationPose,
  createCitizenRoutineState,
  createWildlifeRoutineState,
  getLivingWorldAgentCaps,
  normalizeCitizenRole,
  resolveCitizenRoleTarget,
  selectNextWildlifeState,
  stepCitizenRoutine,
  stepWildlifeRoutine,
  type CitizenRoutineAnchors,
  type CitizenRoutineRole,
  type CitizenRoutineState,
} from '../livingWorldRoutines';

const SAMPLE_ANCHORS: CitizenRoutineAnchors = {
  home: { x: -4, y: 0, z: -3 },
  market: { x: 0, y: 0, z: 0 },
  workByRole: {
    farmer: { x: 5.5, y: 0, z: -2.0 },
    fisher: { x: 4.5, y: 0, z: 5.0 },
    miner: { x: -6.0, y: 0, z: -4.5 },
    craftsman: { x: -3.5, y: 0, z: 4.0 },
    hunter_guild: { x: 1.5, y: 0, z: -6.5 },
  },
};

describe('livingWorldRoutines — Citizen Daily Routine State Machine', () => {
  it('cycles a citizen cleanly through home -> commute_work -> working -> market_social -> commute_home -> home', () => {
    let agent = createCitizenRoutineState({
      id: 'spotlight_farmer_1',
      role: 'farmer',
      anchors: SAMPLE_ANCHORS,
      initialState: 'home',
      speed: 2.4,
    });

    const visited: CitizenRoutineState[] = [agent.state];
    let elapsed = 0;

    for (let step = 0; step < 900; step += 1) {
      elapsed += 0.05;
      agent = stepCitizenRoutine(agent, SAMPLE_ANCHORS, {
        dt: 0.05,
        elapsed,
        timeOfDay: 11,
        boundsRadius: 12,
      });
      if (visited[visited.length - 1] !== agent.state) {
        visited.push(agent.state);
        if (visited.length >= 6) break;
      }
    }

    expect(visited.slice(0, 6)).toEqual([
      'home',
      'commute_work',
      'working',
      'market_social',
      'commute_home',
      'home',
    ]);
  });

  it('assigns distinct role-aware work targets across farmer, fisher, miner, craftsman, and hunter_guild', () => {
    const roles: CitizenRoutineRole[] = [
      'farmer',
      'fisher',
      'miner',
      'craftsman',
      'hunter_guild',
    ];
    const resolvedTargets = roles.map((role) =>
      resolveCitizenRoleTarget(role, SAMPLE_ANCHORS, 42),
    );

    const uniqueKeys = new Set(
      resolvedTargets.map((t) => `${t.x.toFixed(2)},${t.z.toFixed(2)}`),
    );
    expect(uniqueKeys.size).toBe(roles.length);

    expect(normalizeCitizenRole('کشاورز دهکده')).toBe('farmer');
    expect(normalizeCitizenRole('صیاد ساحل')).toBe('fisher');
    expect(normalizeCitizenRole('معدن‌چی')).toBe('miner');
    expect(normalizeCitizenRole('صنعتگر')).toBe('craftsman');
    expect(normalizeCitizenRole('hunter_guild')).toBe('hunter_guild');

    // Verify commuting citizens actually displace toward their role work anchor
    let miner = createCitizenRoutineState({
      id: 'miner_commute',
      role: 'miner',
      anchors: SAMPLE_ANCHORS,
      initialState: 'commute_work',
      speed: 1.8,
    });
    const startDist = Math.hypot(
      miner.target.x - miner.position.x,
      miner.target.z - miner.position.z,
    );
    for (let i = 0; i < 20; i += 1) {
      miner = stepCitizenRoutine(miner, SAMPLE_ANCHORS, { dt: 0.05, timeOfDay: 10 });
    }
    const afterDist = Math.hypot(
      miner.target.x - miner.position.x,
      miner.target.z - miner.position.z,
    );
    expect(afterDist).toBeLessThan(startDist);
  });

  it('aligns citizen facing yaw along velocity and produces non-spinning work/walk animation poses', () => {
    let agent = createCitizenRoutineState({
      id: 'hunter_1',
      role: 'hunter_guild',
      anchors: SAMPLE_ANCHORS,
      initialState: 'commute_work',
      speed: 2.0,
    });
    agent.position = { x: 0, y: 0, z: 0 };
    agent.target = { x: 0, y: 0, z: -6 };
    agent.facingYaw = 0;

    for (let i = 0; i < 25; i += 1) {
      agent = stepCitizenRoutine(agent, SAMPLE_ANCHORS, { dt: 0.05, timeOfDay: 10 });
    }

    // Moving toward -Z means facing yaw converges toward +/-PI
    expect(Math.abs(Math.abs(agent.facingYaw) - Math.PI)).toBeLessThan(0.25);

    const walkPose = computeCitizenAnimationPose('commute_work', 'hunter_guild', 1.2, 0.3, 1);
    const workPose = computeCitizenAnimationPose('working', 'miner', 1.2, 0.3, 1);
    const reducedPose = computeCitizenAnimationPose('working', 'miner', 1.2, 0.3, 1, true);

    expect(walkPose.activityMode).toBe('hunt');
    expect(walkPose.bobY).toBeGreaterThanOrEqual(0);
    expect(workPose.activityMode).toBe('work');
    expect(Math.abs(workPose.actionTwist)).toBeLessThan(0.25);
    expect(reducedPose.bobY).toBe(0);
    expect(reducedPose.actionTwist).toBe(0);
  });

  it('routes blacksmiths to the forge, bakers to the bakery, scholars to the university, and students to school/university', () => {
    const craftAndEduAnchors: CitizenRoutineAnchors = {
      home: { x: -4.5, y: 0, z: 2.0 },
      market: { x: 0.5, y: 0, z: 0.5 },
      forge: { x: -5.2, y: 0, z: 3.8 },
      bakery: { x: 4.8, y: 0, z: -3.4 },
      school: { x: -1.8, y: 0, z: -5.4 },
      university: { x: -4.9, y: 0, z: -3.9 },
      plaza: { x: 0.0, y: 0, z: 1.8 },
    };

    expect(normalizeCitizenRole('آهنگر')).toBe('blacksmith');
    expect(normalizeCitizenRole('نانوا')).toBe('baker');
    expect(normalizeCitizenRole('استاد دانشگاه')).toBe('scholar');
    expect(normalizeCitizenRole('کودک دانش‌آموز')).toBe('child_student');

    expect(resolveCitizenRoleTarget('blacksmith', craftAndEduAnchors, 1)).toEqual(
      craftAndEduAnchors.forge,
    );
    expect(resolveCitizenRoleTarget('baker', craftAndEduAnchors, 1)).toEqual(
      craftAndEduAnchors.bakery,
    );
    expect(resolveCitizenRoleTarget('scholar', craftAndEduAnchors, 1)).toEqual(
      craftAndEduAnchors.university,
    );

    const schoolStudentTarget = resolveCitizenRoleTarget('child_student', craftAndEduAnchors, 1);
    const uniStudentTarget = resolveCitizenRoleTarget('child_student', craftAndEduAnchors, 3);
    expect(schoolStudentTarget).toEqual(craftAndEduAnchors.school);
    expect(uniStudentTarget).toEqual(craftAndEduAnchors.university);
  });

  it('routes child_student through home -> school/university -> plaza/play -> home with energetic walk cadence', () => {
    const eduAnchors: CitizenRoutineAnchors = {
      home: { x: -3.5, y: 0, z: 3.5 },
      market: { x: 2.5, y: 0, z: 2.5 },
      school: { x: -1.5, y: 0, z: -4.5 },
      plaza: { x: 0.0, y: 0, z: 0.0 },
    };

    let child = createCitizenRoutineState({
      id: 'child_1',
      role: 'child_student',
      anchors: eduAnchors,
      initialState: 'home',
      speed: 2.6,
    });
    const adult = createCitizenRoutineState({
      id: 'adult_1',
      role: 'citizen',
      anchors: eduAnchors,
      initialState: 'home',
    });
    const defaultChild = createCitizenRoutineState({
      id: 'child_default_speed',
      role: 'child_student',
      anchors: eduAnchors,
      initialState: 'home',
    });
    expect(defaultChild.speed).toBeGreaterThan(adult.speed);

    const visited: CitizenRoutineState[] = [child.state];
    let schoolTargetSeen = false;
    let plazaPlayTargetSeen = false;
    let elapsed = 0;

    for (let step = 0; step < 900; step += 1) {
      elapsed += 0.05;
      child = stepCitizenRoutine(child, eduAnchors, {
        dt: 0.05,
        elapsed,
        timeOfDay: 11,
        boundsRadius: 12,
      });
      if (child.state === 'commute_work' || child.state === 'working') {
        if (Math.hypot(child.target.x - eduAnchors.school!.x, child.target.z - eduAnchors.school!.z) < 0.05) {
          schoolTargetSeen = true;
        }
      }
      if (child.state === 'market_social') {
        if (Math.hypot(child.target.x - eduAnchors.plaza!.x, child.target.z - eduAnchors.plaza!.z) <= 1.05) {
          plazaPlayTargetSeen = true;
        }
      }
      if (visited[visited.length - 1] !== child.state) {
        visited.push(child.state);
        if (visited.length >= 6) break;
      }
    }

    expect(visited.slice(0, 6)).toEqual([
      'home',
      'commute_work',
      'working',
      'market_social',
      'commute_home',
      'home',
    ]);
    expect(schoolTargetSeen).toBe(true);
    expect(plazaPlayTargetSeen).toBe(true);
  });

  it('produces faster playful walk/play poses for children and sends students home at night', () => {
    const childPlayPose = computeCitizenAnimationPose('market_social', 'child_student', 0.3, 0, 1);
    const adultSocialPose = computeCitizenAnimationPose('market_social', 'citizen', 0.3, 0, 1);

    expect(childPlayPose.activityMode).toBe('walk');
    expect(adultSocialPose.activityMode).toBe('idle');
    expect(childPlayPose.bobY).toBeGreaterThan(adultSocialPose.bobY);

    const anchors: CitizenRoutineAnchors = {
      home: { x: -4, y: 0, z: 3 },
      market: { x: 0, y: 0, z: 0 },
      school: { x: -2, y: 0, z: -5 },
    };
    let student = createCitizenRoutineState({
      id: 'night_student',
      role: 'child_student',
      anchors,
      initialState: 'working',
    });
    student = stepCitizenRoutine(student, anchors, {
      dt: 0.05,
      elapsed: 1,
      timeOfDay: 22.5,
    });
    expect(student.state).toBe('commute_home');
    expect(student.target).toEqual(anchors.home);
  });
});

describe('livingWorldRoutines — Wildlife Ecosystem Routine State Machine', () => {
  it('drives herbivores through foraging and predator-triggered fleeing without ever hunting', () => {
    const herbState = selectNextWildlifeState({
      diet: 'herbivore',
      currentState: 'roaming',
      hunger: 80,
      energy: 80,
      hasPrey: true,
      hasThreat: false,
    });
    expect(herbState).toBe('foraging');

    let deer = createWildlifeRoutineState({
      id: 'deer_1',
      diet: 'herbivore',
      home: { x: 0, y: 0, z: 0 },
      position: { x: 0, y: 0, z: 0 },
      roamRadius: 40,
      baseSpeed: 5,
      initialState: 'roaming',
    });

    // Nearby predator triggers immediate fleeing away from threat
    deer = stepWildlifeRoutine(deer, {
      dt: 0.05,
      elapsed: 1,
      nearestThreatPos: { x: 10, y: 0, z: 0 },
      threatDetectRadius: 60,
    });
    expect(deer.state).toBe('fleeing');
    expect(deer.velocity.x).toBeLessThan(0);
  });

  it('drives hungry carnivores to hunt nearby prey and rest after satiation or exhaustion', () => {
    let wolf = createWildlifeRoutineState({
      id: 'wolf_1',
      diet: 'carnivore',
      home: { x: 0, y: 0, z: 0 },
      position: { x: 0, y: 0, z: 0 },
      roamRadius: 50,
      baseSpeed: 6,
      hunger: 72,
      energy: 85,
      initialState: 'roaming',
    });

    wolf = stepWildlifeRoutine(wolf, {
      dt: 0.05,
      elapsed: 2,
      nearestPreyPos: { x: 25, y: 0, z: 0 },
      preyDetectRadius: 120,
    });
    expect(wolf.state).toBe('hunting');
    expect(wolf.velocity.x).toBeGreaterThan(0);

    // Exhausted carnivore transitions to resting
    const tiredState = selectNextWildlifeState({
      diet: 'carnivore',
      currentState: 'hunting',
      hunger: 30,
      energy: 18,
      hasPrey: false,
    });
    expect(tiredState).toBe('resting');
  });

  it('supports diet-aware omnivore selection across foraging, hunting, and fleeing', () => {
    expect(
      selectNextWildlifeState({
        diet: 'omnivore',
        currentState: 'roaming',
        hunger: 55,
        energy: 75,
        hasThreat: true,
        hasPrey: true,
      }),
    ).toBe('fleeing');

    expect(
      selectNextWildlifeState({
        diet: 'omnivore',
        currentState: 'roaming',
        hunger: 78,
        energy: 75,
        hasThreat: false,
        hasPrey: true,
      }),
    ).toBe('hunting');

    expect(
      selectNextWildlifeState({
        diet: 'omnivore',
        currentState: 'roaming',
        hunger: 40,
        energy: 80,
        hasThreat: false,
        hasPrey: false,
        seed: 2,
      }),
    ).toBe('foraging');
  });

  it('enforces NaN-free, surface-clamped, bounded updates in both planar and spherical modes', () => {
    // Spherical clamping test
    const planetRadius = 25;
    let sphericalBeast = createWildlifeRoutineState({
      id: 'sphere_beast',
      diet: 'herbivore',
      home: { x: 0, y: planetRadius, z: 0 },
      position: { x: 0, y: planetRadius, z: 0 },
      roamRadius: 8,
      baseSpeed: 4,
      surfaceMode: 'spherical',
      planetRadius,
    });

    // Inject extreme dt and corrupt NaN velocity to test resilience
    sphericalBeast.velocity.x = Number.NaN;
    sphericalBeast.position.z = Number.POSITIVE_INFINITY;
    for (let i = 0; i < 40; i += 1) {
      sphericalBeast = stepWildlifeRoutine(sphericalBeast, {
        dt: i === 0 ? Number.NaN : 0.05,
        elapsed: i * 0.05,
        surfaceMode: 'spherical',
        planetRadius,
      });
    }

    const r = Math.hypot(
      sphericalBeast.position.x,
      sphericalBeast.position.y,
      sphericalBeast.position.z,
    );
    expect(Number.isFinite(r)).toBe(true);
    expect(Math.abs(r - planetRadius)).toBeLessThan(1e-3);
    expect(Number.isFinite(sphericalBeast.facingYaw)).toBe(true);

    // Planar worldLimit + terrain clamping test
    let planarBeast = createWildlifeRoutineState({
      id: 'planar_beast',
      diet: 'carnivore',
      home: { x: 820, y: 5, z: -820 },
      position: { x: 9999, y: Number.NaN, z: -9999 },
      roamRadius: 40,
      baseSpeed: 6,
      worldLimit: 840,
    });

    planarBeast = stepWildlifeRoutine(planarBeast, {
      dt: 10, // oversized delta must be clamped safely
      elapsed: 1,
      worldLimit: 840,
      sampleGroundY: () => 4.5,
      minGroundY: 2.0,
    });

    expect(Math.abs(planarBeast.position.x)).toBeLessThanOrEqual(840);
    expect(Math.abs(planarBeast.position.z)).toBeLessThanOrEqual(840);
    expect(Number.isFinite(planarBeast.position.y)).toBe(true);
    expect(planarBeast.position.y).toBeGreaterThanOrEqual(2.0);
  });

  it('enforces monotonically increasing graphicsQuality agent caps for mobile smoothness', () => {
    const low = getLivingWorldAgentCaps('low');
    const med = getLivingWorldAgentCaps('medium');
    const high = getLivingWorldAgentCaps('high');

    expect(low.maxVillageCitizens).toBeLessThan(med.maxVillageCitizens);
    expect(med.maxVillageCitizens).toBeLessThan(high.maxVillageCitizens);
    expect(low.maxWildlife).toBeLessThan(med.maxWildlife);
    expect(med.maxWildlife).toBeLessThan(high.maxWildlife);
  });
});
