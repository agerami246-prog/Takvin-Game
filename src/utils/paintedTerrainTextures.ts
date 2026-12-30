import * as THREE from 'three';

const TEXTURE_SIZE = 256;

let cachedMeadowTexture: THREE.CanvasTexture | null = null;
let cachedCobblestoneTexture: THREE.CanvasTexture | null = null;
let cachedFarmlandTexture: THREE.CanvasTexture | null = null;

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configurePaintedTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function createCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

/**
 * Draw seamlessly tiled strokes across the 256x256 boundary so RepeatWrapping has zero visible seams.
 */
function drawWrapped(
  drawFn: (offsetX: number, offsetY: number) => void,
  size: number = TEXTURE_SIZE
): void {
  const offsets = [-size, 0, size];
  for (const ox of offsets) {
    for (const oy of offsets) {
      drawFn(ox, oy);
    }
  }
}

/**
 * 1. Warm layered sunlit grass brushstrokes (soft olive / emerald / warm-gold variation, NOT flat neon green).
 */
export function getPaintedMeadowTexture(): THREE.CanvasTexture {
  if (cachedMeadowTexture) {
    return cachedMeadowTexture;
  }

  const { canvas, ctx } = createCanvas();
  if (ctx) {
    const rand = createSeededRandom(42109);

    // Base warm sunlit olive-meadow underpainting
    ctx.fillStyle = '#5e7e42';
    ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

    // Broad soft painterly washes for rolling sunlit/shaded patches
    const washPalette = [
      'rgba(82, 112, 54, 0.36)',   // muted moss
      'rgba(106, 134, 62, 0.34)',  // warm sunlit olive
      'rgba(67, 96, 51, 0.32)',    // soft emerald-sage shadow
      'rgba(128, 146, 68, 0.28)',  // golden-ochre highlight wash
      'rgba(74, 107, 58, 0.30)',   // mid-tone meadow green
    ];

    for (let i = 0; i < 65; i++) {
      const cx = rand() * TEXTURE_SIZE;
      const cy = rand() * TEXTURE_SIZE;
      const rx = 22 + rand() * 38;
      const ry = 14 + rand() * 26;
      const angle = (rand() - 0.5) * 0.9;
      const color = washPalette[Math.floor(rand() * washPalette.length)];

      drawWrapped((ox, oy) => {
        ctx.save();
        ctx.translate(cx + ox, cy + oy);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    // Layered hand-painted grass blade & clump brushstrokes
    const strokePalette = [
      'rgba(116, 144, 67, 0.55)',  // sunlit olive blade
      'rgba(142, 158, 76, 0.48)',  // warm gold-tipped grass
      'rgba(71, 102, 52, 0.52)',   // deep emerald-olive tuft
      'rgba(95, 126, 59, 0.50)',   // soft herbal green
      'rgba(162, 168, 88, 0.35)',  // subtle warm sun fleck
    ];

    ctx.lineCap = 'round';
    for (let i = 0; i < 220; i++) {
      const x = rand() * TEXTURE_SIZE;
      const y = rand() * TEXTURE_SIZE;
      const len = 7 + rand() * 14;
      const width = 1.6 + rand() * 2.4;
      const curve = (rand() - 0.5) * 6;
      const color = strokePalette[Math.floor(rand() * strokePalette.length)];

      drawWrapped((ox, oy) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(
          x + ox + curve * 0.6,
          y + oy - len * 0.5,
          x + ox + curve,
          y + oy - len
        );
        ctx.stroke();
      });
    }

    // Subtle clover / warm wildflower specks for organic hand-painted richness
    for (let i = 0; i < 40; i++) {
      const x = rand() * TEXTURE_SIZE;
      const y = rand() * TEXTURE_SIZE;
      const r = 1.2 + rand() * 1.6;
      const isWarmBud = rand() > 0.65;
      const fill = isWarmBud
        ? 'rgba(218, 196, 118, 0.45)'
        : 'rgba(134, 158, 78, 0.48)';

      drawWrapped((ox, oy) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  cachedMeadowTexture = configurePaintedTexture(canvas);
  return cachedMeadowTexture;
}

/**
 * 2. Warm medieval stone pavers with subtle mortar seams and muted earthy variation.
 */
export function getPaintedCobblestoneTexture(): THREE.CanvasTexture {
  if (cachedCobblestoneTexture) {
    return cachedCobblestoneTexture;
  }

  const { canvas, ctx } = createCanvas();
  if (ctx) {
    const rand = createSeededRandom(88317);

    // Warm earthy mortar bed
    ctx.fillStyle = '#5c5346';
    ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

    // Subtle gritty mortar texture variation
    for (let i = 0; i < 90; i++) {
      const x = rand() * TEXTURE_SIZE;
      const y = rand() * TEXTURE_SIZE;
      const r = 4 + rand() * 12;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(76, 68, 57, 0.35)' : 'rgba(104, 94, 80, 0.30)';
      drawWrapped((ox, oy) => {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Hand-painted medieval stone paver palette (warm sandstone, slate-taupe, muted ochre-grey)
    const stonePalette = [
      { base: '#8c8172', highlight: '#a39786', shadow: '#6e6558' },
      { base: '#968773', highlight: '#ad9e88', shadow: '#756958' },
      { base: '#7f786d', highlight: '#948d81', shadow: '#635d54' },
      { base: '#887b68', highlight: '#9e907b', shadow: '#6b6050' },
      { base: '#9b8d7a', highlight: '#b0a28e', shadow: '#7a6e5e' },
    ];

    const rows = 6;
    const cols = 5;
    const rowHeight = TEXTURE_SIZE / rows;
    const colWidth = TEXTURE_SIZE / cols;

    for (let r = 0; r < rows; r++) {
      const rowOffset = (r % 2) * (colWidth * 0.5);
      for (let c = 0; c < cols; c++) {
        const cx = (c * colWidth + rowOffset + (rand() - 0.5) * 4) % TEXTURE_SIZE;
        const cy = r * rowHeight + rowHeight * 0.5 + (rand() - 0.5) * 3;
        const w = colWidth * (0.82 + rand() * 0.1) - 4;
        const h = rowHeight * (0.80 + rand() * 0.1) - 4;
        const cornerRadius = 6 + rand() * 5;
        const angle = (rand() - 0.5) * 0.08;
        const palette = stonePalette[Math.floor(rand() * stonePalette.length)];

        drawWrapped((ox, oy) => {
          ctx.save();
          ctx.translate(cx + ox, cy + oy);
          ctx.rotate(angle);

          // Recessed mortar shadow rim
          ctx.fillStyle = 'rgba(54, 48, 40, 0.65)';
          ctx.beginPath();
          ctx.roundRect(-w * 0.5, -h * 0.5 + 1.5, w, h, cornerRadius);
          ctx.fill();

          // Main stone body
          ctx.fillStyle = palette.base;
          ctx.beginPath();
          ctx.roundRect(-w * 0.5, -h * 0.5, w, h, cornerRadius);
          ctx.fill();

          // Soft painted top-left warm sun bevel highlight
          ctx.fillStyle = palette.highlight;
          ctx.beginPath();
          ctx.roundRect(-w * 0.44, -h * 0.44, w * 0.82, h * 0.55, cornerRadius * 0.75);
          ctx.fill();

          // Lower brush-blended stone shadow tone
          ctx.fillStyle = palette.shadow;
          ctx.beginPath();
          ctx.roundRect(-w * 0.42, -h * 0.02, w * 0.84, h * 0.44, cornerRadius * 0.7);
          ctx.fill();

          // Re-blend center with soft brushstroke
          ctx.fillStyle = palette.base;
          ctx.beginPath();
          ctx.ellipse(0, -h * 0.04, w * 0.36, h * 0.26, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        });
      }
    }

    // Subtle mossy / dusty crevices in mortar seams for aged village feel
    for (let i = 0; i < 32; i++) {
      const x = rand() * TEXTURE_SIZE;
      const y = rand() * TEXTURE_SIZE;
      const r = 2 + rand() * 4;
      ctx.fillStyle = rand() > 0.45
        ? 'rgba(104, 118, 72, 0.24)'
        : 'rgba(138, 124, 102, 0.22)';
      drawWrapped((ox, oy) => {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  cachedCobblestoneTexture = configurePaintedTexture(canvas);
  return cachedCobblestoneTexture;
}

/**
 * 3. Tilled warm soil furrows with subtle crop-row accents.
 */
export function getPaintedFarmlandTexture(): THREE.CanvasTexture {
  if (cachedFarmlandTexture) {
    return cachedFarmlandTexture;
  }

  const { canvas, ctx } = createCanvas();
  if (ctx) {
    const rand = createSeededRandom(61453);

    // Rich warm tilled loam base
    ctx.fillStyle = '#6e4e32';
    ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);

    const furrowCount = 8;
    const furrowPitch = TEXTURE_SIZE / furrowCount;

    // Horizontal tilled soil ridges & troughs
    for (let row = 0; row < furrowCount; row++) {
      const yCenter = row * furrowPitch + furrowPitch * 0.5;

      // Deep shaded furrow trench
      const trenchGrad = ctx.createLinearGradient(
        0,
        yCenter - furrowPitch * 0.5,
        0,
        yCenter + furrowPitch * 0.5
      );
      trenchGrad.addColorStop(0.0, '#4f3621');
      trenchGrad.addColorStop(0.25, '#7c593a');
      trenchGrad.addColorStop(0.5, '#8f6946'); // warm sunlit ridge crest
      trenchGrad.addColorStop(0.78, '#68492e');
      trenchGrad.addColorStop(1.0, '#4f3621');

      ctx.fillStyle = trenchGrad;
      ctx.fillRect(0, row * furrowPitch, TEXTURE_SIZE, furrowPitch);

      // Hand-painted soil clod brushstrokes along the ridge
      for (let i = 0; i < 26; i++) {
        const x = rand() * TEXTURE_SIZE;
        const yJitter = (rand() - 0.5) * (furrowPitch * 0.45);
        const rx = 5 + rand() * 11;
        const ry = 2.2 + rand() * 4.2;
        const isHighlight = rand() > 0.45;
        ctx.fillStyle = isHighlight
          ? 'rgba(158, 118, 78, 0.34)'
          : 'rgba(68, 46, 28, 0.36)';

        drawWrapped((ox, oy) => {
          ctx.beginPath();
          ctx.ellipse(x + ox, yCenter + yJitter + oy, rx, ry, (rand() - 0.5) * 0.25, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Subtle crop-row sprout / golden-green seedling accents along the ridge crest
      const sproutCount = 14;
      const sproutSpacing = TEXTURE_SIZE / sproutCount;
      for (let s = 0; s < sproutCount; s++) {
        const sx = s * sproutSpacing + (rand() - 0.5) * 5;
        const sy = yCenter - 1 + (rand() - 0.5) * 2.5;
        const sproutRadius = 2.0 + rand() * 1.8;

        drawWrapped((ox, oy) => {
          // Soft leaf cluster
          ctx.fillStyle = rand() > 0.35
            ? 'rgba(114, 146, 66, 0.58)'
            : 'rgba(142, 162, 76, 0.52)';
          ctx.beginPath();
          ctx.ellipse(sx + ox, sy + oy, sproutRadius * 1.35, sproutRadius * 0.85, 0.2, 0, Math.PI * 2);
          ctx.fill();

          // Warm sunlit center tip
          ctx.fillStyle = 'rgba(182, 188, 98, 0.45)';
          ctx.beginPath();
          ctx.arc(sx + ox - 0.5, sy + oy - 0.5, sproutRadius * 0.48, 0, Math.PI * 2);
          ctx.fill();
        });
      }
    }
  }

  cachedFarmlandTexture = configurePaintedTexture(canvas);
  return cachedFarmlandTexture;
}
