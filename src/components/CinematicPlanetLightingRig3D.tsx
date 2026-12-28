/**
 * ریگ نورپردازی سینمایی سه‌نقطه‌ای، Rim Light و گرمای شبانه روی سیاره (فاز ۲۴ تا ۲۷ از نقشه‌راه ۷ — فازهای ۲۴۴ تا ۲۴۷ کل)
 *
 * متصل به چرخه شبانه‌روز و sensorySignal هوش مصنوعی آفلاین با مسیر سبک‌وزن ultra_cool.
 */

import React, { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  computeCinematicLightingDirective,
  type TakvinSensoryMood,
} from '../utils/proceduralPbrLighting';

export interface CinematicPlanetLightingRig3DProps {
  readonly villageOriginX: number;
  readonly villageOriginZ: number;
  readonly nightIntensity?: number;
  readonly sensoryMood?: TakvinSensoryMood;
  readonly graphicsQuality?: string;
  readonly thermalPresetId?: string;
}

export const CinematicPlanetLightingRig3D: React.FC<CinematicPlanetLightingRig3DProps> = ({
  villageOriginX,
  villageOriginZ,
  nightIntensity = 0,
  sensoryMood = 'tranquil',
  graphicsQuality,
  thermalPresetId,
}) => {
  const { gl } = useThree();

  const directive = useMemo(
    () =>
      computeCinematicLightingDirective({
        nightIntensity,
        mood: sensoryMood,
        graphicsQuality,
        thermalPresetId,
      }),
    [nightIntensity, sensoryMood, graphicsQuality, thermalPresetId],
  );

  // تنظیم ACESFilmic Tone Mapping و تعادل نور برای خوانایی موبایل
  useEffect(() => {
    if (!gl) return;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = directive.toneMappingExposure;
  }, [gl, directive.toneMappingExposure]);

  return (
    <group name="CinematicPlanetLightingRig3D">
      {/* نور پرکننده آسمان/زمین (Hemisphere Bounce) */}
      <hemisphereLight
        args={[directive.hemiSkyHex, directive.hemiGroundHex, directive.hemiIntensity]}
      />

      {/* نور لبه‌ای (Rim Light) برای تفکیک واضح silhouette آدم‌ها و بناها (خاموش در ultra_cool) */}
      {directive.rimLightEnabled && (
        <directionalLight
          position={[
            villageOriginX + directive.rimLightPosition[0],
            directive.rimLightPosition[1],
            villageOriginZ + directive.rimLightPosition[2],
          ]}
          color={directive.rimLightHex}
          intensity={directive.rimLightIntensity}
        />
      )}

      {/* گرمای مشعل‌ها و پنجره‌های شهر در شب */}
      {directive.warmNightAccentIntensity > 0.05 && (
        <pointLight
          position={[villageOriginX, 16, villageOriginZ]}
          color={directive.warmNightAccentHex}
          intensity={directive.warmNightAccentIntensity * 22}
          distance={95}
          decay={2}
        />
      )}
    </group>
  );
};

export default CinematicPlanetLightingRig3D;
