export type CityLodTier = 'detailed' | 'summary' | 'culled';

export interface CitySpatialNode {
  id: string;
  x: number;
  y: number;
  z: number;
  isCapital?: boolean;
}

export function getChunkKey(x: number, z: number, chunkSize = 40): string {
  const safeSize = chunkSize > 0 ? chunkSize : 40;
  const cx = Math.floor(x / safeSize);
  const cz = Math.floor(z / safeSize);
  return `${cx}:${cz}`;
}

export function computeCityLodMap(
  nodes: readonly CitySpatialNode[],
  focusX: number,
  focusY: number,
  focusZ: number,
  maxDetailedCities: number,
  detailedRadius: number,
  summaryRadius: number,
  outMap?: Map<string, CityLodTier>
): Map<string, CityLodTier> {
  const result = outMap ?? new Map<string, CityLodTier>();
  result.clear();

  const count = nodes.length;
  if (count === 0) {
    return result;
  }

  const detailedRadiusSq = Math.max(0, detailedRadius) * Math.max(0, detailedRadius);
  const summaryRadiusSq = Math.max(0, summaryRadius) * Math.max(0, summaryRadius);
  const maxDetailed = Math.max(0, Math.floor(maxDetailedCities));

  // Keep a small fixed-size insertion buffer of the closest candidate indices within detailedRadiusSq
  const closestIndices: number[] = [];
  const closestDistsSq: number[] = [];

  for (let i = 0; i < count; i++) {
    const node = nodes[i];
    const dx = node.x - focusX;
    const dy = node.y - focusY;
    const dz = node.z - focusZ;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (distSq <= detailedRadiusSq && maxDetailed > 0) {
      // Initial tier is 'summary' until promoted to 'detailed' if in top maxDetailed
      result.set(node.id, 'summary');

      // Capital gets a slight distance bias so capitals win ties/near-ties within detailed radius
      const effectiveDistSq = node.isCapital ? distSq * 0.85 : distSq;

      let insertPos = closestDistsSq.length;
      while (insertPos > 0 && effectiveDistSq < closestDistsSq[insertPos - 1]) {
        insertPos--;
      }

      if (insertPos < maxDetailed) {
        closestIndices.splice(insertPos, 0, i);
        closestDistsSq.splice(insertPos, 0, effectiveDistSq);
        if (closestIndices.length > maxDetailed) {
          closestIndices.pop();
          closestDistsSq.pop();
        }
      }
    } else if (distSq <= summaryRadiusSq) {
      result.set(node.id, 'summary');
    } else {
      result.set(node.id, 'culled');
    }
  }

  for (let j = 0; j < closestIndices.length; j++) {
    const node = nodes[closestIndices[j]];
    result.set(node.id, 'detailed');
  }

  return result;
}
