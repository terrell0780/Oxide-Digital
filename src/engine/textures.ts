import * as THREE from 'three';

export interface ProceduralMaterialSet {
  terrain: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  twig: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  armored: THREE.MeshPhysicalMaterial;
  bark: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  crateWood: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  carPaintRed: THREE.MeshPhysicalMaterial;
  carPaintBlue: THREE.MeshPhysicalMaterial;
  carPaintDark: THREE.MeshPhysicalMaterial;
  carPaintGold: THREE.MeshPhysicalMaterial;
  snow: THREE.MeshStandardMaterial;
  sand: THREE.MeshStandardMaterial;
  sandstone: THREE.MeshStandardMaterial;
  cactusGreen: THREE.MeshStandardMaterial;
  ice: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a tileable linear tangent-space normal map
 * using a 3x3 Sobel operator. Leaves colorSpace linear (NoColorSpace) for accurate lighting.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  maxAniso: number
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const [nCanvas, nCtx] = makeCanvas(w);
  const out = nCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * strength;
      let ny = -dY * strength;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  nCtx.putImageData(out, 0, 0);
  return finalizeTexture(nCanvas, false, repeatX, repeatY, maxAniso);
}

function seededNoise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

export function createProceduralMaterials(maxAniso: number): ProceduralMaterialSet {
  const textures: THREE.Texture[] = [];

  // 1. Terrain Albedo + Sobel Normal + Roughness
  const [terrC, terrCtx] = makeCanvas(512);
  const [terrHC, terrHCtx] = makeCanvas(512);
  const [terrRC, terrRCtx] = makeCanvas(512);
  terrCtx.fillStyle = '#53643f';
  terrCtx.fillRect(0, 0, 512, 512);
  terrHCtx.fillStyle = '#808080';
  terrHCtx.fillRect(0, 0, 512, 512);
  terrRCtx.fillStyle = '#e0e0e0';
  terrRCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 620; i++) {
    const x = seededNoise(i, 1) * 512;
    const y = seededNoise(i, 2) * 512;
    const r = 8 + seededNoise(i, 3) * 26;
    const shade = seededNoise(i, 4);
    const grad = terrCtx.createRadialGradient(x, y, 1, x, y, r);
    const col =
      shade > 0.66
        ? 'rgba(108, 126, 76, 0.30)'
        : shade > 0.33
        ? 'rgba(64, 79, 47, 0.30)'
        : 'rgba(116, 100, 72, 0.24)';
    grad.addColorStop(0, col);
    grad.addColorStop(1, 'rgba(83, 100, 63, 0)');
    terrCtx.fillStyle = grad;
    terrCtx.beginPath();
    terrCtx.arc(x, y, r, 0, Math.PI * 2);
    terrCtx.fill();

    const hVal = Math.floor(105 + shade * 68);
    const hGrad = terrHCtx.createRadialGradient(x, y, 1, x, y, r);
    hGrad.addColorStop(0, `rgba(${hVal},${hVal},${hVal},0.38)`);
    hGrad.addColorStop(1, 'rgba(128,128,128,0)');
    terrHCtx.fillStyle = hGrad;
    terrHCtx.beginPath();
    terrHCtx.arc(x, y, r, 0, Math.PI * 2);
    terrHCtx.fill();

    const rVal = Math.floor(205 + shade * 45);
    terrRCtx.fillStyle = `rgba(${rVal},${rVal},${rVal},0.32)`;
    terrRCtx.beginPath();
    terrRCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
    terrRCtx.fill();
  }
  const terrMap = finalizeTexture(terrC, true, 32, 32, maxAniso);
  const terrNormal = heightCanvasToNormalTexture(terrHC, 2.4, 32, 32, maxAniso);
  const terrRough = finalizeTexture(terrRC, false, 32, 32, maxAniso);
  textures.push(terrMap, terrNormal, terrRough);

  const terrain = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: terrMap,
    normalMap: terrNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: terrRough,
    roughness: 1.0,
    metalness: 0.02,
    vertexColors: true,
  });

  // 2. Wood Planks Albedo + Sobel Normal + Roughness
  const [woodC, woodCtx] = makeCanvas(256);
  const [woodHC, woodHCtx] = makeCanvas(256);
  const [woodRC, woodRCtx] = makeCanvas(256);
  woodCtx.fillStyle = '#8a623f';
  woodCtx.fillRect(0, 0, 256, 256);
  woodHCtx.fillStyle = '#8c8c8c';
  woodHCtx.fillRect(0, 0, 256, 256);
  woodRCtx.fillStyle = '#c8c8c8';
  woodRCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const y = p * 32;
    const tone = p % 2 === 0 ? '#8c6442' : '#7a5536';
    woodCtx.fillStyle = tone;
    woodCtx.fillRect(0, y, 256, 30);
    woodCtx.fillStyle = '#47301e';
    woodCtx.fillRect(0, y + 30, 256, 2);

    woodHCtx.fillStyle = '#9e9e9e';
    woodHCtx.fillRect(0, y, 256, 30);
    woodHCtx.fillStyle = '#242424';
    woodHCtx.fillRect(0, y + 30, 256, 2);

    woodRCtx.fillStyle = p % 2 === 0 ? '#c4c4c4' : '#d6d6d6';
    woodRCtx.fillRect(0, y, 256, 30);
    woodRCtx.fillStyle = '#f2f2f2';
    woodRCtx.fillRect(0, y + 30, 256, 2);

    for (let g = 0; g < 22; g++) {
      const gy = y + Math.floor(seededNoise(p, g) * 28);
      woodCtx.fillStyle = 'rgba(55, 36, 20, 0.25)';
      woodCtx.fillRect(0, gy, 256, 1);
      woodHCtx.fillStyle = '#6c6c6c';
      woodHCtx.fillRect(0, gy, 256, 1);
    }
  }
  const woodMap = finalizeTexture(woodC, true, 1, 1, maxAniso);
  const woodNormal = heightCanvasToNormalTexture(woodHC, 2.2, 1, 1, maxAniso);
  const woodRough = finalizeTexture(woodRC, false, 1, 1, maxAniso);
  textures.push(woodMap, woodNormal, woodRough);

  const wood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: woodRough,
    roughness: 1.0,
    metalness: 0.04,
  });

  const twig = new THREE.MeshStandardMaterial({
    color: 0xc59d6c,
    map: woodMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.92,
    metalness: 0.0,
  });

  // 3. Stone Blocks Albedo + Sobel Normal + Roughness
  const [stoneC, stoneCtx] = makeCanvas(256);
  const [stoneHC, stoneHCtx] = makeCanvas(256);
  const [stoneRC, stoneRCtx] = makeCanvas(256);
  stoneCtx.fillStyle = '#7b7f82';
  stoneCtx.fillRect(0, 0, 256, 256);
  stoneHCtx.fillStyle = '#484848';
  stoneHCtx.fillRect(0, 0, 256, 256);
  stoneRCtx.fillStyle = '#e8e8e8';
  stoneRCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const v = 108 + Math.floor(seededNoise(row, col + 3) * 28);
      stoneCtx.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
      stoneCtx.fillRect(x + 2, y + 2, 60, 60);
      stoneHCtx.fillStyle = `rgb(${v + 46},${v + 46},${v + 46})`;
      stoneHCtx.fillRect(x + 2, y + 2, 60, 60);
      const rv = 192 + Math.floor(seededNoise(row + 7, col) * 44);
      stoneRCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      stoneRCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  const stoneMap = finalizeTexture(stoneC, true, 1, 1, maxAniso);
  const stoneNormal = heightCanvasToNormalTexture(stoneHC, 2.5, 1, 1, maxAniso);
  const stoneRough = finalizeTexture(stoneRC, false, 1, 1, maxAniso);
  textures.push(stoneMap, stoneNormal, stoneRough);

  const stone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneMap,
    normalMap: stoneNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: stoneRough,
    roughness: 1.0,
    metalness: 0.06,
  });

  // 4. Facepunch Rust Corrugated Sheet Metal (Albedo + Sobel Normal + Roughness + Metalness maps)
  const [metC, metCtx] = makeCanvas(512);
  const [metHC, metHCtx] = makeCanvas(512);
  const [metRC, metRCtx] = makeCanvas(512);
  const [metMC, metMCtx] = makeCanvas(512);
  metCtx.fillStyle = '#656e76';
  metCtx.fillRect(0, 0, 512, 512);
  metHCtx.fillStyle = '#808080';
  metHCtx.fillRect(0, 0, 512, 512);
  metRCtx.fillStyle = '#686868';
  metRCtx.fillRect(0, 0, 512, 512);
  metMCtx.fillStyle = '#dedede';
  metMCtx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 24) {
    metCtx.fillStyle = 'rgba(255,255,255,0.11)';
    metCtx.fillRect(x, 0, 10, 512);
    metCtx.fillStyle = 'rgba(0,0,0,0.18)';
    metCtx.fillRect(x + 12, 0, 10, 512);
    metHCtx.fillStyle = '#d4d4d4';
    metHCtx.fillRect(x, 0, 11, 512);
    metHCtx.fillStyle = '#3c3c3c';
    metHCtx.fillRect(x + 12, 0, 11, 512);
  }
  // Welded seam & rivets
  metCtx.fillStyle = 'rgba(20, 22, 24, 0.36)';
  metCtx.fillRect(0, 252, 512, 6);
  metHCtx.fillStyle = '#282828';
  metHCtx.fillRect(0, 252, 512, 6);
  for (let x = 16; x < 512; x += 32) {
    metHCtx.fillStyle = '#ffffff';
    metHCtx.beginPath();
    metHCtx.arc(x, 244, 4, 0, Math.PI * 2);
    metHCtx.arc(x, 266, 4, 0, Math.PI * 2);
    metHCtx.fill();
  }
  // Rust oxidation blotches: rough + non-metallic on corroded areas
  for (let r = 0; r < 34; r++) {
    const rx = seededNoise(r, 9) * 480;
    const ry = seededNoise(r, 11) * 480;
    const rad = 14 + seededNoise(r, 12) * 34;
    const grad = metCtx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    grad.addColorStop(0, 'rgba(138, 58, 28, 0.72)');
    grad.addColorStop(0.6, 'rgba(112, 52, 30, 0.45)');
    grad.addColorStop(1, 'rgba(112, 52, 30, 0)');
    metCtx.fillStyle = grad;
    metCtx.beginPath();
    metCtx.arc(rx, ry, rad, 0, Math.PI * 2);
    metCtx.fill();

    metRCtx.fillStyle = 'rgba(235, 235, 235, 0.85)';
    metRCtx.beginPath();
    metRCtx.arc(rx, ry, rad * 0.85, 0, Math.PI * 2);
    metRCtx.fill();

    metMCtx.fillStyle = 'rgba(42, 42, 42, 0.85)';
    metMCtx.beginPath();
    metMCtx.arc(rx, ry, rad * 0.85, 0, Math.PI * 2);
    metMCtx.fill();
  }

  const metMap = finalizeTexture(metC, true, 1, 1, maxAniso);
  const metNormal = heightCanvasToNormalTexture(metHC, 2.8, 1, 1, maxAniso);
  const metRough = finalizeTexture(metRC, false, 1, 1, maxAniso);
  const metMetal = finalizeTexture(metMC, false, 1, 1, maxAniso);
  textures.push(metMap, metNormal, metRough, metMetal);

  const metal = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: metMap,
    normalMap: metNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: metRough,
    metalnessMap: metMetal,
    roughness: 1.0,
    metalness: 1.0,
  });

  // High-grade Brushed Armored HQM Steel
  const armored = new THREE.MeshPhysicalMaterial({
    color: 0x3b4248,
    normalMap: metNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: metRough,
    roughness: 0.48,
    metalness: 0.92,
    anisotropy: 0.75,
    clearcoat: 0.28,
    clearcoatRoughness: 0.25,
  });

  // 5. Bark + Foliage
  const [barkC, barkCtx] = makeCanvas(256);
  const [barkHC, barkHCtx] = makeCanvas(256);
  barkCtx.fillStyle = '#4a3525';
  barkCtx.fillRect(0, 0, 256, 256);
  barkHCtx.fillStyle = '#808080';
  barkHCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 95; i++) {
    const bx = Math.floor(seededNoise(i, 5) * 250);
    barkCtx.fillStyle = i % 2 === 0 ? '#362418' : '#5b4331';
    barkCtx.fillRect(bx, 0, 5, 256);
    barkHCtx.fillStyle = i % 2 === 0 ? '#454545' : '#bcbcbc';
    barkHCtx.fillRect(bx, 0, 5, 256);
  }
  const barkMap = finalizeTexture(barkC, true, 1, 2, maxAniso);
  const barkNormal = heightCanvasToNormalTexture(barkHC, 2.2, 1, 2, maxAniso);
  textures.push(barkMap, barkNormal);

  const bark = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkMap,
    normalMap: barkNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.9,
    metalness: 0.02,
  });

  // 5b. Pine & Canopy Foliage Cluster Albedo + Normal
  const [folC, folCtx] = makeCanvas(256);
  const [folHC, folHCtx] = makeCanvas(256);
  folCtx.fillStyle = '#244522';
  folCtx.fillRect(0, 0, 256, 256);
  folHCtx.fillStyle = '#6e6e6e';
  folHCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const lx = seededNoise(i, 51) * 256;
    const ly = seededNoise(i, 52) * 256;
    const lr = 4 + seededNoise(i, 53) * 10;
    const ang = seededNoise(i, 54) * Math.PI;
    const tone = seededNoise(i, 55);
    folCtx.save();
    folCtx.translate(lx, ly);
    folCtx.rotate(ang);
    folCtx.fillStyle =
      tone > 0.65 ? '#3b6a34' : tone > 0.3 ? '#2c5328' : '#1b3519';
    folCtx.beginPath();
    folCtx.ellipse(0, 0, lr, lr * 0.48, 0, 0, Math.PI * 2);
    folCtx.fill();
    folCtx.restore();

    folHCtx.save();
    folHCtx.translate(lx, ly);
    folHCtx.rotate(ang);
    const hv = Math.floor(110 + tone * 115);
    folHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    folHCtx.beginPath();
    folHCtx.ellipse(0, 0, lr, lr * 0.48, 0, 0, Math.PI * 2);
    folHCtx.fill();
    folHCtx.restore();
  }
  const folMap = finalizeTexture(folC, true, 2, 2, maxAniso);
  const folNormal = heightCanvasToNormalTexture(folHC, 2.0, 2, 2, maxAniso);
  textures.push(folMap, folNormal);

  const foliage = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: folMap,
    normalMap: folNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.72,
    metalness: 0.03,
  });

  // 6. GTA Urban Asphalt Tarmac (512x512 albedo + normal + wet-sheen roughness)
  const [aspC, aspCtx] = makeCanvas(512);
  const [aspHC, aspHCtx] = makeCanvas(512);
  const [aspRC, aspRCtx] = makeCanvas(512);
  aspCtx.fillStyle = '#25282c';
  aspCtx.fillRect(0, 0, 512, 512);
  aspHCtx.fillStyle = '#787878';
  aspHCtx.fillRect(0, 0, 512, 512);
  aspRCtx.fillStyle = '#d4d4d4';
  aspRCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3600; i++) {
    const x = seededNoise(i, 21) * 512;
    const y = seededNoise(i, 22) * 512;
    const g = 28 + Math.floor(seededNoise(i, 23) * 38);
    aspCtx.fillStyle = `rgb(${g},${g + 1},${g + 3})`;
    aspCtx.fillRect(x, y, 2, 2);
    const hv = 82 + Math.floor(seededNoise(i, 24) * 98);
    aspHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    aspHCtx.fillRect(x, y, 2, 2);
  }
  // Tire wear tracks + wet coastal tarmac sheen patches & micro-fissures
  aspCtx.fillStyle = 'rgba(18, 20, 22, 0.42)';
  aspCtx.fillRect(110, 0, 56, 512);
  aspCtx.fillRect(347, 0, 56, 512);
  aspRCtx.fillStyle = '#686868';
  aspRCtx.fillRect(112, 0, 52, 512);
  aspRCtx.fillRect(349, 0, 52, 512);
  for (let p = 0; p < 12; p++) {
    const px = seededNoise(p, 61) * 512;
    const py = seededNoise(p, 62) * 512;
    const pr = 26 + seededNoise(p, 63) * 44;
    const darkGrad = aspCtx.createRadialGradient(px, py, 2, px, py, pr);
    darkGrad.addColorStop(0, 'rgba(14, 16, 20, 0.28)');
    darkGrad.addColorStop(0.55, 'rgba(14, 16, 20, 0.14)');
    darkGrad.addColorStop(1, 'rgba(14, 16, 20, 0)');
    aspCtx.save();
    aspCtx.translate(px, py);
    aspCtx.scale(0.65, 1.45);
    aspCtx.translate(-px, -py);
    aspCtx.fillStyle = darkGrad;
    aspCtx.beginPath();
    aspCtx.arc(px, py, pr, 0, Math.PI * 2);
    aspCtx.fill();
    aspCtx.restore();

    const roughGrad = aspRCtx.createRadialGradient(px, py, 2, px, py, pr);
    roughGrad.addColorStop(0, 'rgba(42, 42, 42, 0.72)');
    roughGrad.addColorStop(0.55, 'rgba(72, 72, 72, 0.35)');
    roughGrad.addColorStop(1, 'rgba(120, 120, 120, 0)');
    aspRCtx.save();
    aspRCtx.translate(px, py);
    aspRCtx.scale(0.65, 1.45);
    aspRCtx.translate(-px, -py);
    aspRCtx.fillStyle = roughGrad;
    aspRCtx.beginPath();
    aspRCtx.arc(px, py, pr, 0, Math.PI * 2);
    aspRCtx.fill();
    aspRCtx.restore();
  }

  const aspMap = finalizeTexture(aspC, true, 1, 8, maxAniso);
  const aspNormal = heightCanvasToNormalTexture(aspHC, 1.8, 1, 8, maxAniso);
  const aspRough = finalizeTexture(aspRC, false, 1, 8, maxAniso);
  textures.push(aspMap, aspNormal, aspRough);

  const asphalt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: aspMap,
    normalMap: aspNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: aspRough,
    roughness: 1.0,
    metalness: 0.08,
  });

  // 7. Urban Concrete Sidewalks & Building Facades (512x512)
  const [conC, conCtx] = makeCanvas(512);
  const [conHC, conHCtx] = makeCanvas(512);
  const [conRC, conRCtx] = makeCanvas(512);
  conCtx.fillStyle = '#9aa0a4';
  conCtx.fillRect(0, 0, 512, 512);
  conHCtx.fillStyle = '#505050';
  conHCtx.fillRect(0, 0, 512, 512);
  conRCtx.fillStyle = '#d8d8d8';
  conRCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = col * 128;
      const y = row * 128;
      const shade = 144 + Math.floor(seededNoise(row, col + 14) * 20);
      conCtx.fillStyle = `rgb(${shade},${shade + 1},${shade - 1})`;
      conCtx.fillRect(x + 2, y + 2, 124, 124);
      conCtx.strokeStyle = 'rgba(40,42,45,0.45)';
      conCtx.lineWidth = 2;
      conCtx.strokeRect(x + 1, y + 1, 126, 126);
      conHCtx.fillStyle = '#a8a8a8';
      conHCtx.fillRect(x + 2, y + 2, 124, 124);
    }
  }
  for (let i = 0; i < 650; i++) {
    const x = seededNoise(i, 31) * 512;
    const y = seededNoise(i, 32) * 512;
    conCtx.fillStyle = 'rgba(58, 60, 62, 0.14)';
    conCtx.fillRect(x, y, 3, 3);
  }
  const conMap = finalizeTexture(conC, true, 2, 2, maxAniso);
  const conNormal = heightCanvasToNormalTexture(conHC, 2.0, 2, 2, maxAniso);
  const conRough = finalizeTexture(conRC, false, 2, 2, maxAniso);
  textures.push(conMap, conNormal, conRough);

  const concrete = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: conMap,
    normalMap: conNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: conRough,
    roughness: 1.0,
    metalness: 0.04,
  });

  // 8. Military Supply Crate Wood + Olive Paint (256x256)
  const [crC, crCtx] = makeCanvas(256);
  crCtx.fillStyle = '#485437';
  crCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 6; p++) {
    const y = p * 42;
    crCtx.fillStyle = p % 2 === 0 ? '#4e5b3c' : '#404c31';
    crCtx.fillRect(8, y + 2, 240, 38);
    crCtx.fillStyle = '#262d1c';
    crCtx.fillRect(8, y + 40, 240, 2);
  }
  crCtx.strokeStyle = '#d9a43b';
  crCtx.lineWidth = 6;
  crCtx.strokeRect(10, 10, 236, 236);
  const crateMap = finalizeTexture(crC, true, 1, 1, maxAniso);
  textures.push(crateMap);

  const crateWood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: crateMap,
    normalMap: woodNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.62,
    metalness: 0.15,
  });

  // 9. High-Gloss Architectural & Automotive Glass + Clearcoat Metallic Car Paints
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x16293a,
    roughness: 0.08,
    metalness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.95,
  });

  const makeCarPaint = (color: number) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.2,
      metalness: 0.72,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      reflectivity: 0.96,
    });

  const carPaintRed = makeCarPaint(0xb8241c);
  const carPaintBlue = makeCarPaint(0x1f4f8c);
  const carPaintDark = makeCarPaint(0x20242a);
  const carPaintGold = makeCarPaint(0xc28a27);

  // 10. ARK-Style Biomes: Crystalline Snow, Wind-Rippled Desert Sand, Sandstone Mesa, Cactus & Glacial Ice
  const [snowC, snowCtx] = makeCanvas(256);
  const [snowHC, snowHCtx] = makeCanvas(256);
  const [snowRC, snowRCtx] = makeCanvas(256);
  snowCtx.fillStyle = '#ebf2f7';
  snowCtx.fillRect(0, 0, 256, 256);
  snowHCtx.fillStyle = '#808080';
  snowHCtx.fillRect(0, 0, 256, 256);
  snowRCtx.fillStyle = '#b4b4b4';
  snowRCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    const x = seededNoise(i, 41) * 256;
    const y = seededNoise(i, 42) * 256;
    const r = 1.5 + seededNoise(i, 43) * 3.5;
    snowCtx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.72)' : 'rgba(190,214,236,0.3)';
    snowCtx.fillRect(x, y, r, r);
    const hv = i % 2 === 0 ? 158 : 102;
    snowHCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    snowHCtx.fillRect(x, y, r, r);
    if (i % 7 === 0) {
      snowRCtx.fillStyle = '#383838'; // Micro-ice glints
      snowRCtx.fillRect(x, y, 2, 2);
    }
  }
  const snowMap = finalizeTexture(snowC, true, 6, 6, maxAniso);
  const snowNormal = heightCanvasToNormalTexture(snowHC, 1.5, 6, 6, maxAniso);
  const snowRough = finalizeTexture(snowRC, false, 6, 6, maxAniso);
  textures.push(snowMap, snowNormal, snowRough);

  const snow = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: snowMap,
    normalMap: snowNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: snowRough,
    roughness: 0.72,
    metalness: 0.06,
  });

  const [sandC, sandCtx] = makeCanvas(256);
  const [sandHC, sandHCtx] = makeCanvas(256);
  sandCtx.fillStyle = '#d6b16a';
  sandCtx.fillRect(0, 0, 256, 256);
  sandHCtx.fillStyle = '#808080';
  sandHCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const ripple = Math.sin((y / 256) * Math.PI * 16) * 0.5 + 0.5;
    const cMix = Math.round(186 + ripple * 46);
    sandCtx.fillStyle = `rgb(${cMix + 28},${cMix - 6},${Math.round(cMix * 0.58)})`;
    sandCtx.fillRect(0, y, 256, 1);
    const hVal = Math.round(92 + ripple * 82);
    sandHCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
    sandHCtx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 900; i++) {
    const x = seededNoise(i, 71) * 256;
    const y = seededNoise(i, 72) * 256;
    sandCtx.fillStyle = i % 2 === 0 ? 'rgba(245,220,165,0.22)' : 'rgba(145,105,45,0.18)';
    sandCtx.fillRect(x, y, 2, 2);
  }
  const sandMap = finalizeTexture(sandC, true, 8, 8, maxAniso);
  const sandNormal = heightCanvasToNormalTexture(sandHC, 2.2, 8, 8, maxAniso);
  textures.push(sandMap, sandNormal);

  const sand = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: sandMap,
    normalMap: sandNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.82,
    metalness: 0.03,
  });

  const [mesaC, mesaCtx] = makeCanvas(256);
  mesaCtx.fillStyle = '#b46a40';
  mesaCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    mesaCtx.fillStyle = y % 32 === 0 ? '#c97e52' : '#965231';
    mesaCtx.fillRect(0, y, 256, 12);
  }
  const mesaMap = finalizeTexture(mesaC, true, 1, 2, maxAniso);
  textures.push(mesaMap);

  const sandstone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mesaMap,
    normalMap: stoneNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.84,
    metalness: 0.04,
  });

  const cactusGreen = new THREE.MeshStandardMaterial({
    color: 0x3e7336,
    normalMap: folNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.68,
    metalness: 0.02,
  });

  const ice = new THREE.MeshPhysicalMaterial({
    color: 0x7dc7ed,
    normalMap: snowNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.08,
    metalness: 0.1,
    ior: 1.31,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.98,
  });

  // 11. Animated Water Normal Map + Clearcoat Physical Ocean Surface
  const [waterHC, waterHCtx] = makeCanvas(256);
  waterHCtx.fillStyle = '#808080';
  waterHCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const wave1 = Math.sin((x / 256) * Math.PI * 6 + Math.cos((y / 256) * Math.PI * 4));
      const wave2 = Math.cos((y / 256) * Math.PI * 8 + (x / 256) * Math.PI * 2);
      const val = Math.round(128 + (wave1 * 0.55 + wave2 * 0.45) * 44);
      waterHCtx.fillStyle = `rgb(${val},${val},${val})`;
      waterHCtx.fillRect(x, y, 1, 1);
    }
  }
  const waterNormal = heightCanvasToNormalTexture(waterHC, 1.4, 24, 24, maxAniso);
  textures.push(waterNormal);

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x164463,
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.1,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    reflectivity: 0.96,
    transparent: true,
    opacity: 0.92,
  });

  // 12. Soft Ground Contact Shadow Disc
  const [shadC, shadCtx] = makeCanvas(128);
  const shadGrad = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shadGrad.addColorStop(0, 'rgba(6, 8, 10, 0.72)');
  shadGrad.addColorStop(0.55, 'rgba(6, 8, 10, 0.35)');
  shadGrad.addColorStop(1, 'rgba(6, 8, 10, 0)');
  shadCtx.fillStyle = shadGrad;
  shadCtx.fillRect(0, 0, 128, 128);
  const shadTex = finalizeTexture(shadC, true, 1, 1, 1);
  shadTex.wrapS = THREE.ClampToEdgeWrapping;
  shadTex.wrapT = THREE.ClampToEdgeWrapping;
  textures.push(shadTex);

  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });

  return {
    terrain,
    wood,
    twig,
    stone,
    metal,
    armored,
    bark,
    foliage,
    asphalt,
    concrete,
    crateWood,
    glass,
    carPaintRed,
    carPaintBlue,
    carPaintDark,
    carPaintGold,
    snow,
    sand,
    sandstone,
    cactusGreen,
    ice,
    water,
    waterNormal,
    contactShadow,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      terrain.dispose();
      wood.dispose();
      twig.dispose();
      stone.dispose();
      metal.dispose();
      armored.dispose();
      bark.dispose();
      foliage.dispose();
      asphalt.dispose();
      concrete.dispose();
      crateWood.dispose();
      glass.dispose();
      carPaintRed.dispose();
      carPaintBlue.dispose();
      carPaintDark.dispose();
      carPaintGold.dispose();
      snow.dispose();
      sand.dispose();
      sandstone.dispose();
      cactusGreen.dispose();
      ice.dispose();
      water.dispose();
      contactShadow.dispose();
    },
  };
}
