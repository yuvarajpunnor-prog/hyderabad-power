import * as THREE from 'three';

/**
 * Creates crisp procedural architectural facade maps (color, roughness, emissive)
 * so modern IT towers and city buildings look detailed up close without extra draw calls.
 */
export function createFacadeTextureSet(style = 'glass_tower', baseHex = '#1e3a5f', accentHex = '#93c5fd') {
  const size = 512;
  const diffCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const emitCanvas = document.createElement('canvas');
  diffCanvas.width = roughCanvas.width = emitCanvas.width = size;
  diffCanvas.height = roughCanvas.height = emitCanvas.height = size;

  const dCtx = diffCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const eCtx = emitCanvas.getContext('2d');

  // Base mullion/concrete frame
  dCtx.fillStyle = baseHex;
  dCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = style === 'glass_tower' ? '#707070' : '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  const cols = style === 'glass_tower' ? 8 : 6;
  const rows = style === 'glass_tower' ? 10 : 8;
  const cellW = size / cols;
  const cellH = size / rows;

  // Deterministic pseudo-random per window
  let seed = baseHex.charCodeAt(1) * 97 + rows * 31;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const padX = style === 'glass_tower' ? 4 : 9;
      const padY = style === 'glass_tower' ? 5 : 10;
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY * 2;

      const v = rand();
      // Window glass tint
      if (style === 'glass_tower') {
        const grad = dCtx.createLinearGradient(wx, wy, wx, wy + wh);
        grad.addColorStop(0, accentHex);
        grad.addColorStop(1, v > 0.5 ? '#0f2744' : '#16355a');
        dCtx.fillStyle = grad;
        dCtx.fillRect(wx, wy, ww, wh);
        rCtx.fillStyle = '#141414'; // glossy reflective glass
        rCtx.fillRect(wx, wy, ww, wh);
      } else {
        dCtx.fillStyle = v > 0.35 ? '#1e293b' : '#334155';
        dCtx.fillRect(wx, wy, ww, wh);
        rCtx.fillStyle = '#1c1c1c';
        rCtx.fillRect(wx, wy, ww, wh);

        // Window sill ledge
        dCtx.fillStyle = 'rgba(255,255,255,0.22)';
        dCtx.fillRect(wx - 2, wy + wh, ww + 4, 3);
      }

      // Warm/cool interior lit rooms at night
      if (v > 0.38) {
        eCtx.fillStyle = v > 0.72 ? '#fde68a' : v > 0.55 ? '#bae6fd' : '#fed7aa';
        eCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }

    // Floor slab horizontal band
    dCtx.fillStyle = 'rgba(0,0,0,0.22)';
    dCtx.fillRect(0, r * cellH, size, 3);
  }

  const makeTex = (canvas, isColor) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  return {
    map: makeTex(diffCanvas, true),
    roughnessMap: makeTex(roughCanvas, false),
    emissiveMap: makeTex(emitCanvas, true),
  };
}

/**
 * Generates subtle cotton/linen fabric weave bump & roughness texture for realistic clothing.
 */
export function createFabricTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const v = ((x + y) % 4 === 0) ? 148 : 108;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

/**
 * Generates a realistic asphalt road texture with subtle puddle noise mask for wet-road reflections.
 */
export function createWetPuddleRoughnessMap() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#555555'; // damp asphalt base
  ctx.fillRect(0, 0, size, size);

  // Smooth mirror-like puddles
  let s = 42;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 24; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const rad = 14 + rnd() * 28;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, '#0a0a0a'); // mirror puddle center
    g.addColorStop(0.7, '#1a1a1a');
    g.addColorStop(1, 'rgba(85,85,85,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 18);
  return tex;
}
