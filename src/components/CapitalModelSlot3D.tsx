import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  evaluateLuminousRingPulse,
  evaluateSpringPopInScale,
  type CapitalBlenderAssetSpec,
  type LuminousRingPulseResult,
  type SpringPopInResult,
} from '../utils/capitalBlenderAssetEngine';

export interface CapitalModelSlot3DProps {
  spec: CapitalBlenderAssetSpec;
  /** Plays the tactile spring pop-in animation when newly placed */
  isNewlyBuilt?: boolean;
  /** Shows the luminous ground placement ring beneath the selected/active building */
  isSelected?: boolean;
  /** Optional upgrade version/tier key; changing it re-triggers spring pop-in */
  upgradeKey?: number | string;
  /** Spring pop-in duration in seconds */
  popInDurationSec?: number;
  /** Respects reduced-motion preference */
  prefersReducedMotion?: boolean;
  /** Explicit override to display the luminous ground ring */
  showLuminousRing?: boolean;
  /** Existing procedural 3D mesh rendered as graceful fallback */
  children?: React.ReactNode;
}

// Pre-allocated module-level scratch containers for 100% zero-allocation useFrame loops
const _springPopScratch: SpringPopInResult = { scale: 1, yLift: 0, isSettled: true };
const _ringPulseScratch: LuminousRingPulseResult = { scale: 1, opacity: 0.45 };

// Cached availability probe so missing GLB files never cause repeated network 404s or console errors
const glbAvailabilityCache = new Map<string, boolean>();
const glbAvailabilityInFlight = new Map<string, Promise<boolean>>();

function isBrowserWebGlCapable(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function probeCapitalGlbAvailability(url: string): Promise<boolean> {
  if (!isBrowserWebGlCapable() || typeof fetch !== 'function' || !url) {
    return Promise.resolve(false);
  }
  const cached = glbAvailabilityCache.get(url);
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }
  const inFlight = glbAvailabilityInFlight.get(url);
  if (inFlight) {
    return inFlight;
  }

  const probe = (async () => {
    try {
      const response = await fetch(url, { method: 'HEAD' });
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      // Reject missing responses or SPA index.html fallbacks
      const available = response.ok && !contentType.includes('text/html');
      glbAvailabilityCache.set(url, available);
      return available;
    } catch {
      glbAvailabilityCache.set(url, false);
      return false;
    } finally {
      glbAvailabilityInFlight.delete(url);
    }
  })();

  glbAvailabilityInFlight.set(url, probe);
  return probe;
}

interface CapitalSlotErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface CapitalSlotErrorBoundaryState {
  hasError: boolean;
}

class CapitalSlotErrorBoundary extends Component<
  CapitalSlotErrorBoundaryProps,
  CapitalSlotErrorBoundaryState
> {
  state: CapitalSlotErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CapitalSlotErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Gracefully fall back to procedural children without noisy console crashes
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface CapitalGlbInstanceProps {
  spec: CapitalBlenderAssetSpec;
}

const CapitalGlbInstance: React.FC<CapitalGlbInstanceProps> = ({ spec }) => {
  const { scene } = useGLTF(spec.glbPath);

  const prepared = useMemo(() => {
    const cloned = scene.clone(true);
    const clonedMaterials: THREE.Material[] = [];

    cloned.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((mat) => {
              const copy = mat.clone();
              clonedMaterials.push(copy);
              return copy;
            });
          } else {
            const copy = mesh.material.clone();
            clonedMaterials.push(copy);
            mesh.material = copy;
          }
        }
      }
    });

    return { cloned, clonedMaterials };
  }, [scene]);

  useEffect(() => {
    const mats = prepared.clonedMaterials;
    return () => {
      for (let i = 0; i < mats.length; i += 1) {
        mats[i].dispose();
      }
    };
  }, [prepared.clonedMaterials]);

  const safeScale = Number.isFinite(spec.scale) && spec.scale > 0 ? spec.scale : 1;
  const safeYOffset = Number.isFinite(spec.yOffset) ? spec.yOffset : 0;
  const safeRotationY = Number.isFinite(spec.rotationY) ? spec.rotationY : 0;

  return (
    <group
      position={[0, safeYOffset, 0]}
      rotation={[0, safeRotationY, 0]}
      scale={safeScale}
    >
      <primitive object={prepared.cloned} />
    </group>
  );
};

export const CapitalModelSlot3D: React.FC<CapitalModelSlot3DProps> = ({
  spec,
  isNewlyBuilt = false,
  isSelected = false,
  upgradeKey,
  popInDurationSec = 0.62,
  prefersReducedMotion = false,
  showLuminousRing = false,
  children = null,
}) => {
  const animGroupRef = useRef<THREE.Group | null>(null);
  const ringMeshRef = useRef<THREE.Mesh | null>(null);

  const popActiveRef = useRef<boolean>(Boolean(isNewlyBuilt) && !prefersReducedMotion);
  const popElapsedRef = useRef<number>(0);
  const prevNewlyBuiltRef = useRef<boolean>(Boolean(isNewlyBuilt));
  const prevUpgradeKeyRef = useRef<number | string | undefined>(upgradeKey);

  const [glbReady, setGlbReady] = useState<boolean>(() => {
    if (!isBrowserWebGlCapable() || !spec?.glbPath) return false;
    return glbAvailabilityCache.get(spec.glbPath) === true;
  });

  useEffect(() => {
    if (!isBrowserWebGlCapable() || !spec?.glbPath) {
      setGlbReady(false);
      return;
    }
    const cached = glbAvailabilityCache.get(spec.glbPath);
    if (cached !== undefined) {
      setGlbReady(cached);
      return;
    }

    let cancelled = false;
    void probeCapitalGlbAvailability(spec.glbPath).then((available) => {
      if (!cancelled) {
        setGlbReady(available);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [spec.glbPath]);

  // Trigger tactile spring pop-in on newly placed buildings or tier upgrades
  useEffect(() => {
    const newlyBuiltTriggered = Boolean(isNewlyBuilt) && !prevNewlyBuiltRef.current;
    const upgradeTriggered =
      upgradeKey !== undefined &&
      prevUpgradeKeyRef.current !== undefined &&
      upgradeKey !== prevUpgradeKeyRef.current;

    prevNewlyBuiltRef.current = Boolean(isNewlyBuilt);
    prevUpgradeKeyRef.current = upgradeKey;

    if (prefersReducedMotion) {
      popActiveRef.current = false;
      if (animGroupRef.current) {
        animGroupRef.current.scale.set(1, 1, 1);
        animGroupRef.current.position.y = 0;
      }
      return;
    }

    if (newlyBuiltTriggered || upgradeTriggered) {
      popActiveRef.current = true;
      popElapsedRef.current = 0;
      if (animGroupRef.current) {
        animGroupRef.current.scale.set(0.001, 0.001, 0.001);
        animGroupRef.current.position.y = 0;
      }
    }
  }, [isNewlyBuilt, upgradeKey, prefersReducedMotion]);

  // Initial mount scale if spawned as newly built
  useEffect(() => {
    if (popActiveRef.current && !prefersReducedMotion && animGroupRef.current) {
      animGroupRef.current.scale.set(0.001, 0.001, 0.001);
      animGroupRef.current.position.y = 0;
    }
  }, [prefersReducedMotion]);

  const safeRingRadius =
    Number.isFinite(spec.ringRadius) && spec.ringRadius > 0.05 ? spec.ringRadius : 0.85;
  const ringHex = spec.ringHex || '#fbbf24';

  const ringGeometry = useMemo(() => {
    const innerR = Math.max(0.05, safeRingRadius * 0.78);
    return new THREE.RingGeometry(innerR, safeRingRadius, 36);
  }, [safeRingRadius]);

  const ringMaterial = useMemo(() => {
    return new THREE.MeshBasicMaterial({
      color: ringHex,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false,
    });
  }, [ringHex]);

  useEffect(() => {
    return () => {
      ringGeometry.dispose();
    };
  }, [ringGeometry]);

  useEffect(() => {
    return () => {
      ringMaterial.dispose();
    };
  }, [ringMaterial]);

  // 100% zero-allocation, zero-setState animation loop
  useFrame((state, delta) => {
    const dt = Number.isFinite(delta) ? Math.min(Math.max(delta, 0), 0.05) : 0;
    const animGroup = animGroupRef.current;

    if (animGroup && popActiveRef.current) {
      if (prefersReducedMotion) {
        popActiveRef.current = false;
        animGroup.scale.set(1, 1, 1);
        animGroup.position.y = 0;
      } else {
        popElapsedRef.current += dt;
        const sample = evaluateSpringPopInScale(
          popElapsedRef.current,
          popInDurationSec,
          _springPopScratch,
        );
        const s = sample.scale > 0.001 ? sample.scale : 0.001;
        animGroup.scale.set(s, s, s);
        animGroup.position.y = sample.yLift;

        if (sample.isSettled) {
          popActiveRef.current = false;
          animGroup.scale.set(1, 1, 1);
          animGroup.position.y = 0;
        }
      }
    }

    const ringMesh = ringMeshRef.current;
    if (ringMesh) {
      const shouldShowRing = Boolean(
        showLuminousRing || isSelected || isNewlyBuilt || popActiveRef.current,
      );
      if (ringMesh.visible !== shouldShowRing) {
        ringMesh.visible = shouldShowRing;
      }
      if (shouldShowRing) {
        const pulseElapsed = prefersReducedMotion ? 0 : state.clock.elapsedTime;
        const pulse = evaluateLuminousRingPulse(pulseElapsed, _ringPulseScratch);
        ringMesh.scale.set(pulse.scale, pulse.scale, 1);
        ringMaterial.opacity = pulse.opacity;
      }
    }
  });

  const initialRingVisible = Boolean(
    showLuminousRing || isSelected || isNewlyBuilt || popActiveRef.current,
  );

  return (
    <group name={`capital_slot_${spec.slotId}`}>
      <group ref={animGroupRef}>
        {glbReady ? (
          <CapitalSlotErrorBoundary key={spec.glbPath} fallback={children}>
            <Suspense fallback={children}>
              <CapitalGlbInstance spec={spec} />
            </Suspense>
          </CapitalSlotErrorBoundary>
        ) : (
          children
        )}
      </group>

      <mesh
        ref={ringMeshRef}
        geometry={ringGeometry}
        material={ringMaterial}
        position={[0, 0.03, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={initialRingVisible}
        renderOrder={3}
      />
    </group>
  );
};
