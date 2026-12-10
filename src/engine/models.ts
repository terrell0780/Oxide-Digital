import * as THREE from 'three';
import type { BuildingPieceType, BuildingTier, ToolId } from '../game/types';
import type { ProceduralMaterialSet } from './textures';

export function createPineTreeGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();

  // Trunk
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 4.4, 8), mats.bark);
  trunk.position.y = 2.2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Root buttresses
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const root = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.7), mats.bark);
    root.position.set(Math.sin(ang) * 0.28, 0.25, Math.cos(ang) * 0.28);
    root.rotation.y = ang;
    root.rotation.x = 0.35;
    g.add(root);
  }

  // 3 tiered needle boughs
  const tiers = [
    { y: 3.1, r: 1.95, h: 2.3 },
    { y: 4.5, r: 1.5, h: 2.1 },
    { y: 5.8, r: 0.98, h: 1.8 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), mats.foliage);
    cone.position.y = t.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    g.add(cone);
  }

  return g;
}

export function createSnowPineGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 4.4, 8), mats.bark);
  trunk.position.y = 2.2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const tiers = [
    { y: 3.1, r: 2.0, h: 2.3 },
    { y: 4.5, r: 1.55, h: 2.1 },
    { y: 5.8, r: 1.0, h: 1.8 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), mats.foliage);
    cone.position.y = t.y;
    cone.castShadow = true;
    g.add(cone);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.92, t.h * 0.62, 8), mats.snow);
    cap.position.y = t.y + t.h * 0.24;
    cap.castShadow = true;
    g.add(cap);
  }
  return g;
}

export function createCactusGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const main = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.0, 10), mats.cactusGreen);
  main.position.y = 1.5;
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mats.cactusGreen);
  topCap.position.y = 3.0;
  g.add(topCap);

  // Two elbow arms
  for (const [sx, ay, h] of [
    [-0.45, 1.55, 1.1],
    [0.45, 1.9, 0.95],
  ] as const) {
    const horiz = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.56, 8), mats.cactusGreen);
    horiz.rotation.z = Math.PI / 2;
    horiz.position.set(sx * 0.65, ay, 0);
    g.add(horiz);

    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, h, 8), mats.cactusGreen);
    vert.position.set(sx, ay + h * 0.45, 0);
    vert.castShadow = true;
    g.add(vert);
  }
  return g;
}

export function createDesertMesaGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.8, 4.5, 7), mats.sandstone);
  base.position.y = 2.1;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const mid = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 4.1, 4.2, 7), mats.sandstone);
  mid.position.set(0.4, 6.2, -0.3);
  mid.castShadow = true;
  g.add(mid);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 1.4, 7), mats.sandstone);
  cap.position.set(0.4, 8.8, -0.3);
  cap.castShadow = true;
  g.add(cap);
  return g;
}

export function createGlacierPeakGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(new THREE.ConeGeometry(4.6, 8.2, 6), mats.stone);
  rock.position.y = 4.0;
  rock.castShadow = true;
  rock.receiveShadow = true;
  g.add(rock);

  const snowCap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5.2, 6), mats.snow);
  snowCap.position.y = 6.2;
  snowCap.castShadow = true;
  g.add(snowCap);

  for (const [cx, cz, ch] of [
    [-2.4, 1.8, 3.6],
    [2.5, 1.4, 4.2],
    [0.5, -2.6, 3.2],
  ] as const) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), mats.ice);
    shard.scale.set(0.85, ch * 0.55, 0.85);
    shard.position.set(cx, ch * 0.42, cz);
    shard.rotation.y = cx;
    shard.castShadow = true;
    g.add(shard);
  }
  return g;
}

export function createOreNodeGroup(
  kind: 'stone_ore' | 'metal_ore' | 'sulfur_ore',
  mats: ProceduralMaterialSet
): THREE.Group {
  const g = new THREE.Group();

  const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mats.stone);
  mainRock.position.set(0, 0.65, 0);
  mainRock.scale.set(1.15, 0.85, 1.0);
  mainRock.castShadow = true;
  mainRock.receiveShadow = true;
  g.add(mainRock);

  const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), mats.stone);
  sideRock.position.set(0.65, 0.42, 0.35);
  sideRock.castShadow = true;
  g.add(sideRock);

  const backRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), mats.stone);
  backRock.position.set(-0.55, 0.36, -0.4);
  g.add(backRock);

  const veinMat =
    kind === 'metal_ore'
      ? new THREE.MeshStandardMaterial({ color: 0xb97a4b, metalness: 0.82, roughness: 0.24 })
      : kind === 'sulfur_ore'
      ? new THREE.MeshStandardMaterial({ color: 0xd9b826, metalness: 0.25, roughness: 0.35, emissive: 0x332600 })
      : new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.1, roughness: 0.55 });

  for (let i = 0; i < 3; i++) {
    const vein = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), veinMat);
    const ang = (i * Math.PI * 2) / 3 + 0.4;
    vein.position.set(Math.cos(ang) * 0.55, 0.85 + (i % 2) * 0.22, Math.sin(ang) * 0.55);
    vein.rotation.set(i, i * 0.7, 0.3);
    g.add(vein);
  }

  return g;
}

export function createScrapBarrelGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const blueDrumMat = new THREE.MeshStandardMaterial({
    color: 0x2d5e85,
    roughness: 0.42,
    metalness: 0.68,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.25, 16), blueDrumMat);
  body.position.y = 0.625;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  for (const ry of [0.18, 0.62, 1.08, 1.24]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.465, 0.028, 6, 18), mats.metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = ry;
    g.add(ring);
  }

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8),
    new THREE.MeshStandardMaterial({ color: 0xd98a2b, metalness: 0.7, roughness: 0.3 })
  );
  cap.position.set(0.2, 1.26, 0.12);
  g.add(cap);

  return g;
}

export function createCrateGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();

  // Main military crate hull
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.78, 0.88), mats.crateWood);
  body.position.y = 0.39;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Hinged armored lid
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.94), mats.crateWood);
  lid.position.y = 0.82;
  lid.castShadow = true;
  g.add(lid);

  // Steel reinforcement straps
  for (const sx of [-0.48, 0.48]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.96), mats.armored);
    strap.position.set(sx, 0.46, 0);
    g.add(strap);
  }

  // Front brass padlock clasp
  const lock = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.22, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xe6a832, metalness: 0.85, roughness: 0.25 })
  );
  lock.position.set(0, 0.66, 0.48);
  g.add(lock);

  // Subtle green loot ready LED beacon on lid
  const beacon = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.05, 0.08),
    new THREE.MeshStandardMaterial({
      color: 0x4aff88,
      emissive: 0x22cc55,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    })
  );
  beacon.position.set(0, 0.91, 0.34);
  g.add(beacon);

  return g;
}

export function createRealisticVehicleGroup(
  variant: 'red' | 'blue' | 'cruiser' | 'gold',
  mats: ProceduralMaterialSet
): THREE.Group {
  const g = new THREE.Group();
  const paintMat =
    variant === 'red'
      ? mats.carPaintRed
      : variant === 'blue'
      ? mats.carPaintBlue
      : variant === 'gold'
      ? mats.carPaintGold
      : mats.carPaintDark;

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.88, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.2, metalness: 0.92 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe4e8ec, roughness: 0.18, metalness: 0.94 });

  // Lower chassis skirt
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.56, 4.58), paintMat);
  lowerBody.position.y = 0.62;
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  g.add(lowerBody);

  // Hood bulge / trunk deck
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.52, 2.25), paintMat);
  cabin.position.set(0, 1.14, -0.15);
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  g.add(cabin);

  // Windshield + rear + side tinted glass
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 2.32), mats.glass);
  windshield.position.set(0, 1.12, -0.15);
  g.add(windshield);

  // Cruiser police doors & roof lightbar
  if (variant === 'cruiser') {
    const whiteDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.07, 0.48, 1.7),
      new THREE.MeshStandardMaterial({ color: 0xeceae4, roughness: 0.3, metalness: 0.25 })
    );
    whiteDoor.position.set(0, 0.64, -0.05);
    g.add(whiteDoor);

    const lightBarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.12, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0xff2b2b,
        emissive: 0xff1111,
        emissiveIntensity: 2.4,
      })
    );
    lightBarRed.position.set(-0.34, 1.46, -0.1);
    g.add(lightBarRed);

    const lightBarBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.12, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0x2b8bff,
        emissive: 0x1166ff,
        emissiveIntensity: 2.4,
      })
    );
    lightBarBlue.position.set(0.34, 1.46, -0.1);
    g.add(lightBarBlue);
  }

  // Front & rear chrome bumpers + grille
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.2, 0.18), chromeMat);
  frontBumper.position.set(0, 0.42, 2.32);
  g.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.2, 0.18), chromeMat);
  rearBumper.position.set(0, 0.42, -2.32);
  g.add(rearBumper);

  // Headlights & Taillights
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dc,
    emissive: 0xffefc0,
    emissiveIntensity: 2.0,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2a1e,
    emissive: 0xd91810,
    emissiveIntensity: 1.8,
  });
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.08), headLightMat);
    hl.position.set(sx, 0.68, 2.28);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.08), tailLightMat);
    tl.position.set(sx, 0.7, -2.28);
    g.add(tl);
  }

  // 4 Wheels + alloy rims
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.26, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [
    [-0.98, 1.42],
    [0.98, 1.42],
    [-0.98, -1.42],
    [0.98, -1.42],
  ]) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.38, wz);
    tire.castShadow = true;
    g.add(tire);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(wx, 0.38, wz);
    g.add(rim);
  }

  return g;
}

export function createCityBuildingGroup(
  width: number,
  depth: number,
  floors: number,
  accentHex: number,
  mats: ProceduralMaterialSet
): THREE.Group {
  const g = new THREE.Group();
  const floorH = 3.2;
  const totalH = floors * floorH;

  // Ground concrete lobby plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, floorH, depth + 0.4), mats.concrete);
  base.position.y = floorH / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Upper concrete structural tower
  const tower = new THREE.Mesh(new THREE.BoxGeometry(width, totalH, depth), mats.concrete);
  tower.position.y = totalH / 2;
  tower.castShadow = true;
  tower.receiveShadow = true;
  g.add(tower);

  // Tinted glass curtain wall bands on each upper floor
  for (let f = 1; f < floors; f++) {
    const fy = f * floorH + 1.5;
    const bandZ = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 1.75, depth - 0.6), mats.glass);
    bandZ.position.y = fy;
    g.add(bandZ);

    const bandX = new THREE.Mesh(new THREE.BoxGeometry(width - 0.6, 1.75, depth + 0.1), mats.glass);
    bandX.position.y = fy;
    g.add(bandX);
  }

  // Colored commercial cornice sign
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.72, 0.65, depth + 0.25),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    })
  );
  sign.position.y = floorH + 0.1;
  g.add(sign);

  // Roof parapet + HVAC unit
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(width + 0.3, 0.45, depth + 0.3), mats.armored);
  parapet.position.y = totalH + 0.22;
  g.add(parapet);

  const hvac = new THREE.Mesh(new THREE.BoxGeometry(width * 0.35, 1.1, depth * 0.35), mats.metal);
  hvac.position.set(width * 0.15, totalH + 0.75, -depth * 0.12);
  g.add(hvac);

  return g;
}

export function createStreetLampGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.4, 8), mats.armored);
  pole.position.y = 2.7;
  pole.castShadow = true;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.1), mats.armored);
  arm.position.set(0.7, 5.3, 0);
  g.add(arm);

  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.22),
    new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffb84d,
      emissiveIntensity: 2.2,
    })
  );
  bulb.position.set(1.25, 5.2, 0);
  g.add(bulb);

  return g;
}

export function createMonumentTowerGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 10), mats.concrete);
  plinth.position.y = 0.6;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  const legGeo = new THREE.CylinderGeometry(0.18, 0.24, 15.5, 8);
  const offsets = [
    [-2.4, -2.4],
    [2.4, -2.4],
    [-2.4, 2.4],
    [2.4, 2.4],
  ];
  for (const [ox, oz] of offsets) {
    const leg = new THREE.Mesh(legGeo, mats.metal);
    leg.position.set(ox * 0.78, 8.6, oz * 0.78);
    leg.rotation.z = ox > 0 ? 0.085 : -0.085;
    leg.rotation.x = oz > 0 ? -0.085 : 0.085;
    leg.castShadow = true;
    g.add(leg);
  }

  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 4.8), mats.armored);
  deck.position.y = 14.2;
  deck.castShadow = true;
  g.add(deck);

  const shack = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.8, 3.6), mats.metal);
  shack.position.set(0, 2.6, 0);
  shack.castShadow = true;
  shack.receiveShadow = true;
  g.add(shack);

  const radarPivot = new THREE.Group();
  radarPivot.name = 'radarDish';
  radarPivot.position.y = 16.2;

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 2.2, 8), mats.armored);
  radarPivot.add(mast);

  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(1.7, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
    new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.35, metalness: 0.75, side: THREE.DoubleSide })
  );
  dish.rotation.x = Math.PI * 0.68;
  dish.position.set(0, 1.1, 0.3);
  radarPivot.add(dish);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0xff3b2f,
      emissive: 0xff2211,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    })
  );
  beacon.position.set(0, 2.35, 0);
  radarPivot.add(beacon);

  g.add(radarPivot);
  return g;
}

export function createRustDomeGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();

  // Concrete industrial pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.2, 1.0, 16), mats.concrete);
  pad.position.y = 0.5;
  pad.receiveShadow = true;
  pad.castShadow = true;
  g.add(pad);

  // 6 angled structural support legs
  const legGeo = new THREE.CylinderGeometry(0.26, 0.34, 8.8, 8);
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI * 2) / 6;
    const leg = new THREE.Mesh(legGeo, mats.metal);
    leg.position.set(Math.cos(ang) * 5.2, 4.6, Math.sin(ang) * 5.2);
    leg.rotation.z = Math.cos(ang) * 0.22;
    leg.rotation.x = -Math.sin(ang) * 0.22;
    leg.castShadow = true;
    g.add(leg);
  }

  // Central feed pipe + control shack
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 7.0, 12), mats.armored);
  pipe.position.y = 3.8;
  pipe.castShadow = true;
  g.add(pipe);

  // Equatorial catwalk ring
  const catwalk = new THREE.Mesh(new THREE.TorusGeometry(6.3, 0.28, 6, 24), mats.armored);
  catwalk.rotation.x = Math.PI / 2;
  catwalk.position.y = 9.4;
  catwalk.castShadow = true;
  g.add(catwalk);

  // Iconic Sphere Tank hull
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(5.6, 24, 18), mats.metal);
  sphere.position.y = 10.6;
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  g.add(sphere);

  // Horizontal & vertical welded steel ribs
  const eqBand = new THREE.Mesh(new THREE.TorusGeometry(5.65, 0.14, 6, 28), mats.armored);
  eqBand.rotation.x = Math.PI / 2;
  eqBand.position.y = 10.6;
  g.add(eqBand);

  const upperBand = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.11, 6, 24), mats.armored);
  upperBand.rotation.x = Math.PI / 2;
  upperBand.position.y = 13.9;
  g.add(upperBand);

  // Top cupola & rotating aviation beacon
  const cupola = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 0.9, 12), mats.armored);
  cupola.position.y = 16.3;
  cupola.castShadow = true;
  g.add(cupola);

  const radarPivot = new THREE.Group();
  radarPivot.name = 'radarDish';
  radarPivot.position.y = 17.2;

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8), mats.armored);
  mast.position.y = 0.7;
  radarPivot.add(mast);

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xff3b2f,
      emissive: 0xff2211,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    })
  );
  beacon.position.y = 1.9;
  radarPivot.add(beacon);

  g.add(radarPivot);
  return g;
}

export function createFurnaceGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.95, 10), mats.stone);
  base.position.y = 0.48;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 0.55, 10), mats.stone);
  dome.position.y = 1.22;
  dome.castShadow = true;
  g.add(dome);

  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.65, 8), mats.metal);
  chimney.position.y = 1.72;
  chimney.castShadow = true;
  g.add(chimney);

  const hearth = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.34, 0.24),
    new THREE.MeshStandardMaterial({
      color: 0xff6a1a,
      emissive: 0xff4500,
      emissiveIntensity: 2.4,
      roughness: 0.3,
    })
  );
  hearth.name = 'furnaceFlame';
  hearth.position.set(0, 0.34, 0.6);
  g.add(hearth);

  return g;
}

export function createSleepingBagGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  const fabricMat = new THREE.MeshStandardMaterial({ color: 0x45583a, roughness: 0.88, metalness: 0.02 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.85 });

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 1.95), fabricMat);
  pad.position.y = 0.08;
  pad.castShadow = true;
  pad.receiveShadow = true;
  g.add(pad);

  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.36), pillowMat);
  pillow.position.set(0, 0.16, -0.72);
  g.add(pillow);

  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 1.2), mats.twig);
  flap.position.set(0, 0.16, 0.22);
  g.add(flap);
  return g;
}

export function createContactShadowMesh(mats: ProceduralMaterialSet, radius = 0.85): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mats.contactShadow);
  mesh.position.y = 0.03;
  mesh.renderOrder = -1;
  return mesh;
}

export function createCampfireGroup(mats: ProceduralMaterialSet): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const ang = (i * Math.PI * 2) / 7;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), mats.stone);
    stone.position.set(Math.cos(ang) * 0.56, 0.12, Math.sin(ang) * 0.56);
    g.add(stone);
  }
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.88, 6), mats.bark);
    log.rotation.z = Math.PI / 2 - 0.32;
    log.rotation.y = (i * Math.PI) / 2 + 0.3;
    log.position.y = 0.22;
    g.add(log);
  }
  const ember = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.45, 7),
    new THREE.MeshStandardMaterial({
      color: 0xff6a1a,
      emissive: 0xff4500,
      emissiveIntensity: 2.2,
      roughness: 0.3,
    })
  );
  ember.position.y = 0.26;
  ember.name = 'campfireFlame';
  g.add(ember);
  return g;
}

export function createBuildingPieceGroup(
  type: BuildingPieceType,
  tier: BuildingTier,
  mats: ProceduralMaterialSet
): THREE.Group {
  const g = new THREE.Group();
  const mat =
    tier === 'twig'
      ? mats.twig
      : tier === 'wood'
      ? mats.wood
      : tier === 'stone'
      ? mats.stone
      : tier === 'metal'
      ? mats.metal
      : mats.armored;

  if (type === 'foundation') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.5, 3.0), mat);
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    const postMat = mats.bark;
    for (const [px, pz] of [
      [-1.38, -1.38],
      [1.38, -1.38],
      [-1.38, 1.38],
      [1.38, 1.38],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), postMat);
      post.position.set(px, -0.1, pz);
      g.add(post);
    }
  } else if (type === 'wall') {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.7, 0.22), mat);
    panel.position.y = 1.35;
    panel.castShadow = true;
    panel.receiveShadow = true;
    g.add(panel);

    const beamTop = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.16, 0.28), mats.bark);
    beamTop.position.y = 2.7;
    g.add(beamTop);
    const beamBot = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.16, 0.28), mats.bark);
    beamBot.position.y = 0.08;
    g.add(beamBot);
  } else if (type === 'doorway') {
    const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.7, 0.24), mat);
    leftJamb.position.set(-1.075, 1.35, 0);
    leftJamb.castShadow = true;
    leftJamb.receiveShadow = true;
    g.add(leftJamb);

    const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.7, 0.24), mat);
    rightJamb.position.set(1.075, 1.35, 0);
    rightJamb.castShadow = true;
    rightJamb.receiveShadow = true;
    g.add(rightJamb);

    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 0.26), mat);
    lintel.position.set(0, 2.425, 0);
    lintel.castShadow = true;
    g.add(lintel);
  } else if (type === 'roof') {
    const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 3.1), mat);
    roofSlab.castShadow = true;
    roofSlab.receiveShadow = true;
    g.add(roofSlab);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.18, 0.3), mats.bark);
    ridge.position.y = 0.16;
    g.add(ridge);
  } else if (type === 'tool_cupboard') {
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.75, 0.72), mats.wood);
    cabinet.position.y = 0.875;
    cabinet.castShadow = true;
    cabinet.receiveShadow = true;
    g.add(cabinet);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.55, 0.06), mats.bark);
    doorTrim.position.set(0, 0.88, 0.36);
    g.add(doorTrim);

    const lock = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.2, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xd98a2b, metalness: 0.85, roughness: 0.25 })
    );
    lock.position.set(0.28, 0.9, 0.4);
    g.add(lock);
  }

  return g;
}

export function createSurvivorAvatarGroup(accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const jacketMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.65, metalness: 0.08 });
  const denimMat = new THREE.MeshStandardMaterial({ color: 0x243142, roughness: 0.82 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.6, metalness: 0.15 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc99c7c, roughness: 0.68 });
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.4, metalness: 0.5 });

  // Articulated Left & Right Legs (pivoted at hip y = 0.82)
  const makeLeg = (name: string, x: number) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, 0.82, 0);

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.22), denimMat);
    leg.position.y = -0.34;
    leg.castShadow = true;
    pivot.add(leg);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.28), bootMat);
    boot.position.set(0, -0.73, -0.02);
    boot.castShadow = true;
    pivot.add(boot);
    return pivot;
  };
  g.add(makeLeg('leftLeg', -0.15));
  g.add(makeLeg('rightLeg', 0.15));

  // Torso + tactical vest + backpack
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.3), jacketMat);
  torso.position.y = 1.16;
  torso.castShadow = true;
  g.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.48, 0.34), gearMat);
  vest.position.y = 1.18;
  g.add(vest);

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.2), gearMat);
  pack.position.set(0, 1.2, 0.24);
  pack.castShadow = true;
  g.add(pack);

  // Articulated Left & Right Arms (pivoted at shoulder y = 1.44)
  const makeArm = (name: string, x: number, withHandMount: boolean) => {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(x, 1.44, 0);

    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.18), jacketMat);
    sleeve.position.y = -0.24;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), skinMat);
    hand.position.y = -0.54;
    pivot.add(hand);

    if (withHandMount) {
      const mount = new THREE.Group();
      mount.name = 'handMount';
      mount.position.set(0, -0.52, -0.18);
      pivot.add(mount);
    }
    return pivot;
  };
  g.add(makeArm('leftArm', -0.37, false));
  g.add(makeArm('rightArm', 0.37, true));

  // Head + Shades + Cap (facing -Z forward in local space)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 14), skinMat);
  head.position.y = 1.7;
  head.castShadow = true;
  g.add(head);

  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.08), bootMat);
  shades.position.set(0, 1.72, -0.18);
  g.add(shades);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.14, 12), jacketMat);
  cap.position.y = 1.83;
  g.add(cap);

  return g;
}

export function createEnemyGroup(
  archetype: 'wolf' | 'raider' | 'juggernaut' | 'scientist'
): THREE.Group {
  const g = new THREE.Group();

  if (archetype === 'wolf') {
    const fur = new THREE.MeshStandardMaterial({ color: 0x4b4642, roughness: 0.88 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xffaa22,
      emissive: 0xff6600,
      emissiveIntensity: 1.5,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.48, 1.2), fur);
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.46), fur);
    head.position.set(0, 0.84, 0.72);
    head.castShadow = true;
    g.add(head);

    for (const [lx, lz] of [
      [-0.18, 0.42],
      [0.18, 0.42],
      [-0.18, -0.42],
      [0.18, -0.42],
    ]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), fur);
      leg.position.set(lx, 0.25, lz);
      g.add(leg);
    }
    for (const ex of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), eyeMat);
      eye.position.set(ex, 0.9, 0.96);
      g.add(eye);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.45, 6), fur);
    tail.rotation.x = -1.1;
    tail.position.set(0, 0.7, -0.75);
    g.add(tail);
    return g;
  }

  if (archetype === 'scientist') {
    // Facepunch Rust Cobalt Hazmat Scientist
    const suitBlue = new THREE.MeshStandardMaterial({ color: 0x20598a, roughness: 0.52, metalness: 0.12 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0xd9a429, roughness: 0.6 });
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.35, metalness: 0.78 });
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd24a,
      emissive: 0x443200,
      emissiveIntensity: 0.8,
      roughness: 0.1,
      metalness: 0.2,
      clearcoat: 1.0,
    });

    for (const lx of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.22), suitBlue);
      leg.position.set(lx, 0.4, 0);
      leg.castShadow = true;
      g.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.74, 0.34), suitBlue);
    torso.position.y = 1.15;
    torso.castShadow = true;
    g.add(torso);

    const o2Tank = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.48, 8), strapMat);
    o2Tank.position.set(0, 1.22, -0.24);
    g.add(o2Tank);

    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), suitBlue);
    hood.position.y = 1.74;
    hood.castShadow = true;
    g.add(hood);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.14), visorMat);
    visor.position.set(0, 1.74, 0.17);
    g.add(visor);

    const lr300 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.78), gunMat);
    lr300.position.set(0.32, 1.16, 0.38);
    g.add(lr300);
    return g;
  }

  if (archetype === 'raider') {
    const jacket = new THREE.MeshStandardMaterial({ color: 0x733229, roughness: 0.76 });
    const armor = new THREE.MeshStandardMaterial({ color: 0x383d42, roughness: 0.4, metalness: 0.65 });
    const visorMat = new THREE.MeshStandardMaterial({
      color: 0xff3b2f,
      emissive: 0xcc2211,
      emissiveIntensity: 1.6,
    });

    for (const lx of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.8, 0.22), armor);
      leg.position.set(lx, 0.4, 0);
      leg.castShadow = true;
      g.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.34), jacket);
    torso.position.y = 1.15;
    torso.castShadow = true;
    g.add(torso);

    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 10), armor);
    helm.position.y = 1.74;
    helm.castShadow = true;
    g.add(helm);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.1), visorMat);
    visor.position.set(0, 1.74, 0.19);
    g.add(visor);

    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.72), armor);
    gun.position.set(0.32, 1.15, 0.38);
    g.add(gun);
    return g;
  }

  const heavyArmor = new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.35, metalness: 0.8 });
  const hazardYellow = new THREE.MeshStandardMaterial({ color: 0xd98a2b, roughness: 0.5, metalness: 0.3 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xff5522,
    emissive: 0xff3300,
    emissiveIntensity: 2.0,
  });

  for (const lx of [-0.22, 0.22]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 0.3), heavyArmor);
    leg.position.set(lx, 0.475, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.92, 0.52), heavyArmor);
  torso.position.y = 1.4;
  torso.castShadow = true;
  g.add(torso);

  for (const sx of [-0.52, 0.52]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.48), hazardYellow);
    pauldron.position.set(sx, 1.72, 0);
    g.add(pauldron);
  }

  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.36, 10), heavyArmor);
  helm.position.y = 2.08;
  g.add(helm);

  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.12), glowMat);
  slit.position.set(0, 2.1, 0.23);
  g.add(slit);

  return g;
}

export function createFirstPersonToolGroup(
  itemId: ToolId,
  mats: ProceduralMaterialSet
): THREE.Group {
  const g = new THREE.Group();

  if (itemId === 'rock') {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), mats.stone);
    rock.scale.set(1.15, 0.85, 1.0);
    g.add(rock);
  } else if (itemId === 'hatchet' || itemId === 'pickaxe') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.56, 8), mats.wood);
    handle.rotation.x = Math.PI / 4;
    g.add(handle);
    const head = new THREE.Mesh(
      itemId === 'hatchet'
        ? new THREE.BoxGeometry(0.06, 0.16, 0.22)
        : new THREE.BoxGeometry(0.05, 0.08, 0.36),
      mats.stone
    );
    head.position.set(0, 0.18, -0.18);
    g.add(head);
  } else if (itemId === 'bow') {
    const curve = new THREE.TorusGeometry(0.32, 0.022, 6, 16, Math.PI);
    const arc = new THREE.Mesh(curve, mats.wood);
    arc.rotation.z = -Math.PI / 2;
    g.add(arc);
    const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.52, 6), mats.bark);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0, -0.1);
    g.add(arrow);
  } else if (itemId === 'rifle') {
    // Iconic Facepunch Rust AK-47 with shovel-handle wood stock & curved magazine
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.11, 0.44), mats.armored);
    g.add(receiver);
    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.22), mats.wood);
    handguard.position.set(0, 0.01, -0.28);
    g.add(handguard);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.38, 10), mats.metal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.44);
    g.add(barrel);
    const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 8), mats.armored);
    gasTube.rotation.x = Math.PI / 2;
    gasTube.position.set(0, 0.052, -0.32);
    g.add(gasTube);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.05, 0.02), mats.armored);
    frontSight.position.set(0, 0.055, -0.58);
    g.add(frontSight);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.18, 0.075), mats.metal);
    mag.position.set(0, -0.11, -0.1);
    mag.rotation.x = -0.28;
    g.add(mag);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.09, 0.26), mats.wood);
    stock.position.set(0, -0.02, 0.3);
    stock.rotation.x = 0.12;
    g.add(stock);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.12, 0.05), mats.bark);
    grip.position.set(0, -0.08, 0.12);
    grip.rotation.x = 0.35;
    g.add(grip);
  } else if (itemId === 'torch') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.48, 8), mats.wood);
    shaft.rotation.x = Math.PI / 5;
    g.add(shaft);
    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.04, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b2e23, roughness: 0.95 })
    );
    wrap.position.set(0, 0.18, -0.14);
    wrap.rotation.x = Math.PI / 5;
    g.add(wrap);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.048, 0.13, 8),
      new THREE.MeshStandardMaterial({
        color: 0xff8822,
        emissive: 0xff5500,
        emissiveIntensity: 2.6,
        roughness: 0.2,
      })
    );
    flame.name = 'torchFlame';
    flame.position.set(0, 0.27, -0.19);
    g.add(flame);
  } else if (itemId === 'syringe') {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10),
      new THREE.MeshPhysicalMaterial({
        color: 0x9cf5b0,
        emissive: 0x208844,
        emissiveIntensity: 0.6,
        roughness: 0.15,
        clearcoat: 1.0,
      })
    );
    barrel.rotation.x = Math.PI / 3;
    g.add(barrel);
    const plunger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0xcd412b, roughness: 0.5 })
    );
    plunger.rotation.x = Math.PI / 3;
    plunger.position.set(0, -0.06, 0.11);
    g.add(plunger);
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 6), mats.armored);
    needle.rotation.x = Math.PI / 3;
    needle.position.set(0, 0.07, -0.12);
    g.add(needle);
  } else if (itemId === 'sleeping_bag') {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: 0x45583a, roughness: 0.88 })
    );
    roll.rotation.z = Math.PI / 2;
    g.add(roll);
  } else if (itemId === 'furnace') {
    const mini = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.22, 8), mats.stone);
    g.add(mini);
  } else if (itemId === 'building_plan') {
    const scroll = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.22, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x3b6ea5, roughness: 0.7 })
    );
    scroll.rotation.x = -0.5;
    g.add(scroll);
  } else if (itemId === 'hammer') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.45, 8), mats.wood);
    handle.rotation.x = Math.PI / 4;
    g.add(handle);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.16), mats.metal);
    head.position.set(0, 0.15, -0.15);
    g.add(head);
  } else {
    const med = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.1, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.85 })
    );
    g.add(med);
  }

  return g;
}
