/**
 * ستون نور، حلقه تپنده و پیکان سه‌بعدی راهنمای بصری روی سیاره (فاز ۵ از نقشه‌راه ۷ — فاز ۲۲۵ کل)
 *
 * کاملاً Zero-Allocation در useFrame، دارای .dispose() قطعی و سازگار با ultra_cool و prefersReducedMotion.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  VISUAL_ONBOARDING_UPDATE_EVENT,
  computeVisualBeaconTransformInPlace,
  createVisualBeaconSpatialScratch,
  type VisualBeaconActivePayload,
} from '../utils/visualOnboarding';

export interface VisualOnboardingBeacon3DProps {
  readonly villageOriginX: number;
  readonly villageOriginZ: number;
  readonly getGroundY?: (x: number, z: number) => number;
  readonly thermalPresetId?: string;
  readonly prefersReducedMotion?: boolean;
}

const DEFAULT_PAYLOAD: VisualBeaconActivePayload = {
  visible: false,
  target: 'village_center',
  colorHex: '#38bdf8',
  icon: '🧭',
  urgency: 'normal',
};

export const VisualOnboardingBeacon3D: React.FC<VisualOnboardingBeacon3DProps> = ({
  villageOriginX,
  villageOriginZ,
  getGroundY,
  thermalPresetId,
  prefersReducedMotion = false,
}) => {
  const [beacon, setBeacon] = useState<VisualBeaconActivePayload>(DEFAULT_PAYLOAD);
  const groupRef = useRef<THREE.Group | null>(null);
  const ringRef = useRef<THREE.Mesh | null>(null);
  const arrowRef = useRef<THREE.Mesh | null>(null);
  const pillarRef = useRef<THREE.Mesh | null>(null);
  const scratchRef = useRef(createVisualBeaconSpatialScratch());
  const phaseRef = useRef(0);

  const isUltraCool = thermalPresetId === 'ultra_cool';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onUpdate = (evt: Event) => {
      const custom = evt as CustomEvent<VisualBeaconActivePayload>;
      if (custom.detail) {
        setBeacon(custom.detail);
      }
    };
    window.addEventListener(VISUAL_ONBOARDING_UPDATE_EVENT, onUpdate);
    return () => {
      window.removeEventListener(VISUAL_ONBOARDING_UPDATE_EVENT, onUpdate);
    };
  }, []);

  const assets = useMemo(() => {
    const radialSegs = isUltraCool ? 12 : 24;
    const ringGeo = new THREE.RingGeometry(0.72, 1.0, radialSegs);
    ringGeo.rotateX(-Math.PI / 2);

    const pillarGeo = new THREE.CylinderGeometry(0.28, 0.95, 1, radialSegs, 1, true);
    const arrowGeo = new THREE.OctahedronGeometry(1.35, 0);

    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const pillarMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const arrowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#38bdf8'),
      emissive: new THREE.Color('#38bdf8'),
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.3,
    });

    return { ringGeo, pillarGeo, arrowGeo, ringMat, pillarMat, arrowMat };
  }, [isUltraCool]);

  useEffect(() => {
    return () => {
      assets.ringGeo.dispose();
      assets.pillarGeo.dispose();
      assets.arrowGeo.dispose();
      assets.ringMat.dispose();
      assets.pillarMat.dispose();
      assets.arrowMat.dispose();
    };
  }, [assets]);

  useEffect(() => {
    assets.ringMat.color.set(beacon.colorHex);
    assets.pillarMat.color.set(beacon.colorHex);
    assets.arrowMat.color.set(beacon.colorHex);
    assets.arrowMat.emissive.set(beacon.colorHex);
  }, [assets, beacon.colorHex]);

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group || !beacon.visible) return;

    const scratch = computeVisualBeaconTransformInPlace(
      scratchRef.current,
      beacon.target,
      villageOriginX,
      villageOriginZ,
      getGroundY,
    );

    group.position.set(scratch.x, scratch.y, scratch.z);

    if (prefersReducedMotion || isUltraCool) {
      if (ringRef.current) {
        ringRef.current.scale.set(scratch.ringRadius, 1, scratch.ringRadius);
      }
      if (pillarRef.current) {
        pillarRef.current.scale.set(1, scratch.pillarHeight, 1);
        pillarRef.current.position.set(0, scratch.pillarHeight * 0.5, 0);
      }
      if (arrowRef.current) {
        arrowRef.current.position.set(0, scratch.arrowBaseY - scratch.y, 0);
      }
      return;
    }

    const speed = beacon.urgency === 'alert' ? 3.4 : 2.1;
    phaseRef.current = (phaseRef.current + Math.min(delta, 0.05) * speed) % (Math.PI * 2);
    const pulse = 0.5 + 0.5 * Math.sin(phaseRef.current);

    if (ringRef.current) {
      const s = scratch.ringRadius * (0.9 + pulse * 0.24);
      ringRef.current.scale.set(s, 1, s);
      assets.ringMat.opacity = 0.48 + pulse * 0.34;
    }

    if (pillarRef.current) {
      pillarRef.current.scale.set(1, scratch.pillarHeight, 1);
      pillarRef.current.position.set(0, scratch.pillarHeight * 0.5, 0);
      assets.pillarMat.opacity = 0.14 + pulse * 0.12;
    }

    if (arrowRef.current) {
      const localArrowY = scratch.arrowBaseY - scratch.y + Math.sin(phaseRef.current) * 1.4;
      arrowRef.current.position.set(0, localArrowY, 0);
      arrowRef.current.rotation.y = phaseRef.current;
    }
  });

  if (!beacon.visible) {
    return null;
  }

  return (
    <group ref={groupRef} name="VisualOnboardingBeacon3D">
      <mesh ref={ringRef} geometry={assets.ringGeo} material={assets.ringMat} />
      <mesh ref={pillarRef} geometry={assets.pillarGeo} material={assets.pillarMat} />
      <mesh ref={arrowRef} geometry={assets.arrowGeo} material={assets.arrowMat} />
    </group>
  );
};

export default VisualOnboardingBeacon3D;
