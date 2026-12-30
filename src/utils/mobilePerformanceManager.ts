import * as THREE from 'three';

export type GraphicsQualityTier = 'low' | 'medium' | 'high';

export interface MobileGraphicsBudget {
  maxDpr: number;
  maxInstancedCitizens: number;
  maxParticles: number;
  maxVisibleDetailedCities: number;
  shadowsEnabled: boolean;
}

/**
 * Returns safe mobile-first graphics budget limits based on device class and quality tier.
 */
export function getMobileGraphicsBudget(
  isMobile: boolean,
  quality: GraphicsQualityTier
): MobileGraphicsBudget {
  if (isMobile) {
    switch (quality) {
      case 'low':
        return {
          maxDpr: 1.0,
          maxInstancedCitizens: 120,
          maxParticles: 60,
          maxVisibleDetailedCities: 1,
          shadowsEnabled: false,
        };
      case 'medium':
        return {
          maxDpr: 1.25,
          maxInstancedCitizens: 250,
          maxParticles: 150,
          maxVisibleDetailedCities: 2,
          shadowsEnabled: false,
        };
      case 'high':
        return {
          maxDpr: 1.5,
          maxInstancedCitizens: 450,
          maxParticles: 300,
          maxVisibleDetailedCities: 3,
          shadowsEnabled: true,
        };
    }
  }

  switch (quality) {
    case 'low':
      return {
        maxDpr: 1.25,
        maxInstancedCitizens: 300,
        maxParticles: 150,
        maxVisibleDetailedCities: 1,
        shadowsEnabled: false,
      };
    case 'medium':
      return {
        maxDpr: 1.5,
        maxInstancedCitizens: 650,
        maxParticles: 400,
        maxVisibleDetailedCities: 2,
        shadowsEnabled: true,
      };
    case 'high':
      return {
        maxDpr: 2.0,
        maxInstancedCitizens: 1200,
        maxParticles: 800,
        maxVisibleDetailedCities: 3,
        shadowsEnabled: true,
      };
  }
}

function disposeMaterial(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(matRecord)) {
    const value = matRecord[key];
    if (value && typeof value === 'object' && 'isTexture' in value && (value as THREE.Texture).isTexture) {
      (value as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

/**
 * Safely and recursively disposes geometries, materials, and attached textures
 * within a Three.js Object3D hierarchy to prevent WebGL memory leaks on mobile.
 */
export function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;

  root.traverse((node) => {
    const meshNode = node as THREE.Mesh;

    if (meshNode.geometry && typeof meshNode.geometry.dispose === 'function') {
      meshNode.geometry.dispose();
    }

    if (meshNode.material) {
      if (Array.isArray(meshNode.material)) {
        for (const mat of meshNode.material) {
          if (mat && typeof mat.dispose === 'function') {
            disposeMaterial(mat);
          }
        }
      } else if (typeof meshNode.material.dispose === 'function') {
        disposeMaterial(meshNode.material);
      }
    }
  });
}
