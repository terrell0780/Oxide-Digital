import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BUILDING_PLACE_COST,
  BUILDING_UPGRADE_COST,
  EMOTE_OPTIONS,
  ISLAND_MONUMENTS,
  PLAYABLE_RADIUS,
  WORLD_RADIUS,
  adjustThirdPersonZoom,
  biomeAt,
  biomeLabel,
  calculateDayNightState,
  computeDynamicFov,
  computeEmotePose,
  deductResources,
  grantSpawnedItemToHotbar,
  gridCoordAt,
  groundHeightAt,
  nextBuildingTier,
  pickRandomIslandSpawn,
  radiationAt,
  snapBuildingPosition,
  stepHotbarIndex,
} from '../game/rules';
import {
  DEFAULT_KEY_BINDINGS,
  computeRenderSettings,
  formatKeyCodeLabel,
} from '../game/customInstructions';
import type {
  BiomeId,
  BuildingPiece,
  BuildingPieceType,
  CameraMode,
  CombatRuleset,
  CustomInstructionsConfig,
  DayNightState,
  EmoteId,
  GamePhase,
  HotbarSlot,
  KeyBindingsConfig,
  RemotePlayer,
  ResourceBag,
  ResourceNodeState,
  RunSummary,
  ToolId,
} from '../game/types';
import { AudioEngine } from './audio';
import {
  createBuildingPieceGroup,
  createCactusGroup,
  createCampfireGroup,
  createCityBuildingGroup,
  createContactShadowMesh,
  createCrateGroup,
  createDesertMesaGroup,
  createEnemyGroup,
  createFirstPersonToolGroup,
  createFurnaceGroup,
  createGlacierPeakGroup,
  createMonumentTowerGroup,
  createOreNodeGroup,
  createPineTreeGroup,
  createRealisticVehicleGroup,
  createRustDomeGroup,
  createScrapBarrelGroup,
  createSleepingBagGroup,
  createSnowPineGroup,
  createStreetLampGroup,
  createSurvivorAvatarGroup,
} from './models';
import { createProceduralMaterials, type ProceduralMaterialSet } from './textures';

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  hunger: number;
  thirst: number;
  rads: number;
  hasSleepingBag: boolean;
  furnaceCount: number;
  compassDeg: number;
  dayNight: DayNightState;
  promptText: string;
  hitmarkerActive: boolean;
  hurtFlash: number;
  gamepadConnected: boolean;
  buildPieceType: BuildingPieceType;
  nearbyPlayers: number;
  timeSurvivedSec: number;
  resourcesGathered: number;
  structuresBuilt: number;
  hostilesEliminated: number;
  cameraMode: CameraMode;
  actionKeyLabel: string;
  cameraKeyLabel: string;
  emoteKeyLabel: string;
  mapKeyLabel: string;
  activeEmote: EmoteId | null;
  biome: BiomeId;
  biomeLabel: string;
  playerX: number;
  playerY: number;
  playerZ: number;
  gridCoord: string;
  discoveredMonuments: string[];
  combatMode: CombatRuleset;
  respawnX: number | null;
  respawnZ: number | null;
  godMode: boolean;
  flyMode: boolean;
}

export interface WorldCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onResourcesChange: (bag: ResourceBag) => void;
  onHotbarChange: (slots: HotbarSlot[], activeIndex: number) => void;
  onGameOver: (summary: RunSummary) => void;
  onSendMove: (x: number, y: number, z: number, yaw: number, tool: ToolId, hp: number) => void;
  onPlaceBuilding: (piece: Omit<BuildingPiece, 'serverId' | 'ownerId' | 'ownerName' | 'createdAt' | 'hp' | 'maxHp' | 'tier'>) => void;
  onUpgradeBuilding: (buildingId: string) => void;
  onKillEnemyElo: (enemyElo: number) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onEmoteTriggered?: (emote: EmoteId) => void;
  onPlayerDeathTelemetry?: (killer: string, victim: string, weapon: string, victimIsPlayer: boolean) => void;
}

interface ActiveResourceNode {
  state: ResourceNodeState;
  group: THREE.Group;
  hitFlash: number;
  baseScale: number;
}

interface ActiveEnemy {
  id: string;
  archetype: 'wolf' | 'raider' | 'juggernaut' | 'scientist';
  group: THREE.Group;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  state: 'patrol' | 'approach' | 'windup' | 'attack' | 'recover' | 'ko';
  stateTimer: number;
  hitFlash: number;
  telegraphRing: THREE.Mesh;
  eloValue: number;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: THREE.Color;
}

// Module-scope scratch math objects (Zero GC inside render loop)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _scale = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _ndcCenter = new THREE.Vector2(0, 0);

function weaponLabelForTool(tool: ToolId | null): string {
  switch (tool) {
    case 'rifle':
      return 'Rust AK-47';
    case 'bow':
      return 'Hunting Bow';
    case 'hatchet':
      return 'Stone Hatchet';
    case 'pickaxe':
      return 'Stone Pickaxe';
    case 'hammer':
      return 'Building Hammer';
    case 'torch':
      return 'Salvaged Torch';
    default:
      return 'Starter Rock';
  }
}

const BUILD_PIECE_ORDER: BuildingPieceType[] = [
  'foundation',
  'wall',
  'doorway',
  'roof',
  'tool_cupboard',
];

export class SurvivalWorld {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private mats: ProceduralMaterialSet;
  public audio: AudioEngine;

  private sky: Sky;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private campfireLight: THREE.PointLight;
  private torchLight: THREE.PointLight;
  private streetLights: THREE.PointLight[] = [];
  private stars: THREE.Points;
  private waterMesh: THREE.Mesh;
  private monumentRadar: THREE.Object3D | null = null;
  private campfireFlame: THREE.Object3D | null = null;

  // Player & Controls
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'third';
  private camBlend = 1;
  private baseFov = 78;
  private currentFov = 78;
  private thirdPersonDist = 3.9;
  private smoothThirdPersonDist = 3.9;
  private camSmoothPos = new THREE.Vector3(0, groundHeightAt(0, 8), 8);
  private landingDip = 0;
  private recoilPitch = 0;
  private muzzleFlashLight!: THREE.PointLight;
  private muzzleFlashTimer = 0;
  private tracerMesh!: THREE.Mesh;
  private tracerTimer = 0;
  private ambientMotes!: THREE.Points;
  private ambientMotePositions!: Float32Array;
  private ambientMoteMat!: THREE.PointsMaterial;
  private keyBindings: KeyBindingsConfig = { ...DEFAULT_KEY_BINDINGS };
  private playerPos = new THREE.Vector3(0, groundHeightAt(0, 8), 8);
  private playerVel = new THREE.Vector3(0, 0, 0);
  private respawnAnchor: { x: number; z: number } | null = null;
  private activeFurnaces: Array<{ x: number; z: number; light: THREE.PointLight }> = [];
  private furnaceAccum = 0;
  private yaw = 0;
  private pitch = -0.05;
  private grounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private walkDist = 0;
  private lastFootstepDist = 0;

  private hp = 100;
  private maxHp = 100;
  private hunger = 92;
  private thirst = 88;
  private rads = 0;
  private combatMode: CombatRuleset = 'pvp';
  private discoveredMonuments = new Set<string>(['metro-boulevard']);
  private adminGodMode = false;
  private adminFlyMode = false;
  private hurtFlash = 0;
  private trauma = 0;
  private hitstopTimer = 0;
  private attackCooldown = 0;
  private toolSwingAnim = 0;
  private hitmarkerTimer = 0;
  private activeEmote: EmoteId | null = null;
  private emoteElapsed = 0;
  private emoteDuration = 0;
  private emoteWheelOpen = false;
  private remoteEmotes = new Map<string, { emote: EmoteId; elapsed: number; duration: number }>();

  private timeSurvivedSec = 0;
  private resourcesGathered = 0;
  private structuresBuilt = 0;
  private hostilesEliminated = 0;
  private worldTimeSec = 85;

  private resources: ResourceBag = {
    wood: 120,
    stone: 80,
    metal: 20,
    scrap: 15,
    cloth: 20,
  };

  private hotbar: HotbarSlot[] = [
    { slot: 0, itemId: 'rifle', name: 'Assault Rifle (AK-47)', count: 1, roleHint: 'E / LMB Fire' },
    { slot: 1, itemId: 'hatchet', name: 'Stone Hatchet', count: 1, roleHint: '2.5x Wood' },
    { slot: 2, itemId: 'building_plan', name: 'Building Plan', count: 1, roleHint: 'Place Bases' },
    { slot: 3, itemId: 'hammer', name: 'Hammer', count: 1, roleHint: 'Upgrade Tier' },
    { slot: 4, itemId: 'bow', name: 'Hunting Bow', count: 1, roleHint: 'Ranged Combat' },
    { slot: 5, itemId: 'syringe', name: 'Medical Syringe', count: 2, roleHint: '+45 HP / -20 RADS' },
  ];
  private activeSlotIndex = 0;
  private buildPieceIndex = 0;

  // Viewmodel (1st person held item) & 3rd Person Articulated Avatar
  private viewModelPivot = new THREE.Group();
  private currentViewModel: THREE.Group | null = null;
  private currentViewModelId: ToolId | null = null;
  private localAvatar: THREE.Group;
  private localHandTool: THREE.Group | null = null;
  private localHandToolId: ToolId | null = null;

  // Ghost build preview
  private ghostGroup: THREE.Group | null = null;
  private ghostMat: THREE.MeshBasicMaterial;
  private ghostPieceType: BuildingPieceType | null = null;

  // World entities
  private resourceNodes: ActiveResourceNode[] = [];
  private buildingGroups = new Map<string, { piece: BuildingPiece; group: THREE.Group }>();
  private remotePlayerGroups = new Map<string, { data: RemotePlayer; group: THREE.Group }>();
  private enemies: ActiveEnemy[] = [];
  private attackTokens = 2;

  // Particle ring buffer
  private particleCount = 140;
  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleCursor = 0;

  // Input state
  private keysHeld = new Set<string>();
  private pointerDown = false;
  private actionKeyHeld = false;
  private isDraggingLook = false;
  private prevGamepadButtons: boolean[] = [];
  private gamepadConnected = false;

  // Callbacks & loop handles
  private callbacks: WorldCallbacks;
  private frameId = 0;
  private lastTimestamp = 0;
  private hudEmitAccum = 0;
  private netMoveAccum = 0;
  private disposed = false;

  // Bound event listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: () => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onResizeBound: () => void;

  constructor(container: HTMLElement, callbacks: WorldCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.audio = new AudioEngine();

    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = null;

    this.camera = new THREE.PerspectiveCamera(
      78,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.1,
      480
    );
    this.scene.add(this.camera);
    this.camera.add(this.viewModelPivot);
    this.viewModelPivot.position.set(0.32, -0.28, -0.52);

    this.torchLight = new THREE.PointLight(0xff8c32, 0, 15, 1.7);
    this.torchLight.position.set(0.32, -0.1, -0.65);
    this.camera.add(this.torchLight);

    // Studio IBL reflections via RoomEnvironment for realistic GTA car paint & Rust steel
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createProceduralMaterials(maxAniso);

    // Sky & 3-Point Outdoor Lighting (Key Sun + Cool Sky Hemisphere + Opposite Cool Rim Light)
    this.sky = new Sky();
    this.sky.scale.setScalar(1000);
    this.scene.add(this.sky);
    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['turbidity'].value = 6.2;
    skyUniforms['rayleigh'].value = 1.75;
    skyUniforms['mieCoefficient'].value = 0.005;
    skyUniforms['mieDirectionalG'].value = 0.82;

    this.hemiLight = new THREE.HemisphereLight(0xb2d8f2, 0x4b4236, 0.84);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 190;
    const d = 56;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.radius = 2.4;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.018;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8bb8e8, 0.52);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    // Starfield for night cycle
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(300 * 3);
    for (let i = 0; i < 300; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 240;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 15;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xfff8e7, size: 1.4, transparent: true, opacity: 0 })
    );
    this.scene.add(this.stars);

    // Terrain, GTA Coastal Boulevard, ARK Biomes & Ocean
    this.buildTerrain();
    this.buildUrbanDistrict();
    this.buildBiomeLandmarks();
    this.waterMesh = this.buildOcean();

    // Local 3rd-Person Articulated Survivor Avatar + Ground Contact Shadow
    this.localAvatar = createSurvivorAvatarGroup(0xcd412b);
    this.localAvatar.add(createContactShadowMesh(this.mats, 0.72));
    this.localAvatar.visible = false;
    this.scene.add(this.localAvatar);

    // Rust Starter Camp near (-8.5, 4): Campfire, Stone Furnace, Tool Cupboard, Sleeping Bag
    this.campfireLight = new THREE.PointLight(0xff7b29, 2.6, 18, 1.8);
    const cfY = groundHeightAt(-8.5, 4);
    this.campfireLight.position.set(-8.5, cfY + 0.9, 4);
    this.scene.add(this.campfireLight);

    const campfire = createCampfireGroup(this.mats);
    campfire.position.set(-8.5, cfY, 4);
    this.campfireFlame = campfire.getObjectByName('campfireFlame') || null;
    this.scene.add(campfire);

    const starterFurnace = createFurnaceGroup(this.mats);
    starterFurnace.position.set(-10.5, groundHeightAt(-10.5, 3.2), 3.2);
    this.scene.add(starterFurnace);

    const starterBag = createSleepingBagGroup(this.mats);
    starterBag.position.set(-6.6, groundHeightAt(-6.6, 5.2), 5.2);
    starterBag.rotation.y = 0.4;
    this.scene.add(starterBag);

    const starterTc = createBuildingPieceGroup('tool_cupboard', 'wood', this.mats);
    starterTc.position.set(-10.8, groundHeightAt(-10.8, 5.6), 5.6);
    starterTc.rotation.y = 0.5;
    this.scene.add(starterTc);

    // Iconic Facepunch Rust Landmark: The Dome (Sphere Tank) at (0, -48) + Radtown Relay at (-24, -20)
    const domeY = groundHeightAt(0, -48);
    const rustDome = createRustDomeGroup(this.mats);
    rustDome.position.set(0, domeY, -48);
    this.monumentRadar = rustDome.getObjectByName('radarDish') || null;
    this.scene.add(rustDome);

    const relayTower = createMonumentTowerGroup(this.mats);
    relayTower.position.set(-24, groundHeightAt(-24, -20), -20);
    relayTower.scale.setScalar(0.75);
    this.scene.add(relayTower);

    // Ghost material for building preview
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x4ad4ff,
      transparent: true,
      opacity: 0.42,
      wireframe: false,
      depthWrite: false,
    });

    // Pooled Particle Ring Buffer
    const pGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.particleCount);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.particleCount; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        size: 1,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeTranslation(0, -100, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.scene.add(this.particleMesh);

    // Muzzle flash light + crisp bullet/arrow tracer streak (zero GC)
    this.muzzleFlashLight = new THREE.PointLight(0xffb44c, 0, 12, 2);
    this.scene.add(this.muzzleFlashLight);

    const tracerGeo = new THREE.BoxGeometry(0.032, 0.032, 1.0);
    const tracerMat = new THREE.MeshBasicMaterial({
      color: 0xffe084,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.tracerMesh = new THREE.Mesh(tracerGeo, tracerMat);
    this.tracerMesh.visible = false;
    this.scene.add(this.tracerMesh);

    // Drifting biome-tinted atmospheric motes (snow flurries / desert dust / forest pollen)
    const moteCount = 120;
    this.ambientMotePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      this.ambientMotePositions[i * 3] = (Math.random() - 0.5) * 36;
      this.ambientMotePositions[i * 3 + 1] = Math.random() * 11;
      this.ambientMotePositions[i * 3 + 2] = (Math.random() - 0.5) * 36;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(this.ambientMotePositions, 3));
    this.ambientMoteMat = new THREE.PointsMaterial({
      color: 0xf4efe6,
      size: 0.11,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    this.ambientMotes = new THREE.Points(moteGeo, this.ambientMoteMat);
    this.ambientMotes.frustumCulled = false;
    this.scene.add(this.ambientMotes);

    this.populateWorldProps();
    this.spawnEnemies();
    this.refreshViewModel();
    this.updateDayNight(0);

    // High-Fidelity Post-Processing Pipeline (GPU MSAA + HDR Bloom; Software GL stays direct + fast)
    if (!this.isSoftwareGl) {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      const maxSamples = this.renderer.capabilities.maxSamples || 4;
      const rt = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: Math.min(4, maxSamples),
      });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.3, 0.42, 0.84);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.onKeyDownBound = this.handleKeyDown.bind(this);
    this.onKeyUpBound = this.handleKeyUp.bind(this);
    this.onBlurBound = this.handleWindowBlur.bind(this);
    this.onMouseMoveBound = this.handleMouseMove.bind(this);
    this.onMouseDownBound = this.handleMouseDown.bind(this);
    this.onMouseUpBound = this.handleMouseUp.bind(this);
    this.onWheelBound = this.handleWheel.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onResizeBound = this.handleResize.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onBlurBound);
    window.addEventListener('resize', this.onResizeBound);
    this.renderer.domElement.addEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.addEventListener('wheel', this.onWheelBound, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('mouseup', this.onMouseUpBound);

    this.callbacks.onResourcesChange({ ...this.resources });
    this.callbacks.onHotbarChange([...this.hotbar], this.activeSlotIndex);
    this.spawnRandomly();

    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  }

  private buildTerrain() {
    const segs = 96;
    const size = WORLD_RADIUS * 2.2;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const forestCol = new THREE.Color(0x5f7b48);
    const cityTurfCol = new THREE.Color(0x738559);
    const sandCol = new THREE.Color(0xd9b56c);
    const snowCol = new THREE.Color(0xeef4f8);
    const rockCol = new THREE.Color(0x767a7e);
    const blended = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = groundHeightAt(x, z);
      pos.setY(i, y);

      const dist = Math.hypot(x, z);
      const biome = biomeAt(x, z);

      if (y < 0.25 || dist > PLAYABLE_RADIUS - 11) {
        blended.copy(sandCol);
      } else if (biome === 'snow') {
        blended.copy(y > 6.8 ? rockCol : snowCol);
        if (z > -24) {
          blended.lerp(cityTurfCol, Math.max(0, Math.min(1, (z + 24) / 10)));
        }
      } else if (biome === 'desert') {
        blended.copy(y > 4.4 ? rockCol : sandCol);
        if (x < 24) {
          blended.lerp(cityTurfCol, Math.max(0, Math.min(1, (24 - x) / 10)));
        }
      } else if (biome === 'city') {
        blended.copy(y > 4.0 ? rockCol : cityTurfCol);
      } else {
        blended.copy(y > 3.8 ? rockCol : forestCol);
      }

      colors[i * 3] = blended.r;
      colors[i * 3 + 1] = blended.g;
      colors[i * 3 + 2] = blended.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrain = new THREE.Mesh(geo, this.mats.terrain);
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildBiomeLandmarks() {
    // Eastern Scorched Desert: Sandstone Canyon Mesas
    const mesas: Array<{ x: number; z: number; scale: number; rot: number }> = [
      { x: 35, z: 6, scale: 1.05, rot: 0.2 },
      { x: 48, z: -6, scale: 1.25, rot: 1.1 },
      { x: 30, z: 30, scale: 0.92, rot: -0.6 },
    ];
    for (const m of mesas) {
      const mesa = createDesertMesaGroup(this.mats);
      mesa.position.set(m.x, groundHeightAt(m.x, m.z) - 0.4, m.z);
      mesa.scale.setScalar(m.scale);
      mesa.rotation.y = m.rot;
      this.scene.add(mesa);
    }

    // Northern Arctic Snow: Glacial Ice Peaks
    const glaciers: Array<{ x: number; z: number; scale: number; rot: number }> = [
      { x: -34, z: -36, scale: 1.15, rot: 0.4 },
      { x: 32, z: -38, scale: 1.1, rot: -0.8 },
      { x: 14, z: -60, scale: 1.35, rot: 1.5 },
    ];
    for (const g of glaciers) {
      const peak = createGlacierPeakGroup(this.mats);
      peak.position.set(g.x, groundHeightAt(g.x, g.z) - 0.5, g.z);
      peak.scale.setScalar(g.scale);
      peak.rotation.y = g.rot;
      this.scene.add(peak);
    }
  }

  private buildUrbanDistrict() {
    const roadY = groundHeightAt(0, 0);

    // Main GTA Coastal Asphalt Highway along x=0, z in [-44, 16]
    const road = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.14, 62), this.mats.asphalt);
    road.position.set(0, roadY + 0.02, -14);
    road.receiveShadow = true;
    this.scene.add(road);

    // Double yellow dashed highway centerline + crisp white shoulder lines (polygonOffset prevents z-fighting)
    const yellowLineMat = new THREE.MeshStandardMaterial({
      color: 0xe3a82b,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const whiteLineMat = new THREE.MeshStandardMaterial({
      color: 0xe8e4dc,
      roughness: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    for (let z = -42; z <= 14; z += 4.2) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 2.1), yellowLineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, roadY + 0.1, z);
      this.scene.add(dash);
    }
    for (const sx of [-4.6, 4.6]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 60), whiteLineMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(sx, roadY + 0.1, -14);
      this.scene.add(edge);
    }

    // Raised concrete sidewalks flanking the boulevard
    for (const sx of [-6.4, 6.4]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 62), this.mats.concrete);
      walk.position.set(sx, roadY + 0.08, -14);
      walk.receiveShadow = true;
      walk.castShadow = true;
      this.scene.add(walk);
    }

    // Streetlamps lining both sides of the boulevard
    const lampZPositions = [11, -3, -17, -31];
    for (const z of lampZPositions) {
      const leftLamp = createStreetLampGroup(this.mats);
      leftLamp.position.set(-5.7, roadY + 0.15, z);
      this.scene.add(leftLamp);

      const rightLamp = createStreetLampGroup(this.mats);
      rightLamp.position.set(5.7, roadY + 0.15, z);
      rightLamp.rotation.y = Math.PI;
      this.scene.add(rightLamp);
    }

    // Warm street lights for atmospheric dusk/night reflections on cars
    for (const lz of [2, -18]) {
      const sl = new THREE.PointLight(0xffb85c, 0.4, 24, 1.8);
      sl.position.set(0, roadY + 5.2, lz);
      this.scene.add(sl);
      this.streetLights.push(sl);
    }

    // 4 Realistic Clearcoat GTA Vehicles parked along the boulevard
    const cars: Array<{ variant: 'red' | 'blue' | 'cruiser' | 'gold'; x: number; z: number; rotY: number }> = [
      { variant: 'red', x: -3.1, z: 0.5, rotY: 0.08 },
      { variant: 'cruiser', x: 3.1, z: -10.5, rotY: Math.PI - 0.1 },
      { variant: 'blue', x: -3.2, z: -22.5, rotY: 0.04 },
      { variant: 'gold', x: 3.2, z: 12.0, rotY: -0.18 },
    ];
    for (const c of cars) {
      const car = createRealisticVehicleGroup(c.variant, this.mats);
      const carShadow = createContactShadowMesh(this.mats, 2.4);
      carShadow.scale.set(0.62, 1, 1.15);
      carShadow.position.y = 0.02;
      car.add(carShadow);
      car.position.set(c.x, roadY + 0.09, c.z);
      car.rotation.y = c.rotY;
      this.scene.add(car);
    }

    // 4 Multi-Story GTA City Buildings along both sides of the boulevard
    const buildings: Array<{ w: number; d: number; floors: number; accent: number; x: number; z: number }> = [
      { w: 9.5, d: 11, floors: 4, accent: 0xcd412b, x: -13.6, z: -2 },
      { w: 9.5, d: 10, floors: 3, accent: 0x4ad4ff, x: 13.6, z: -4 },
      { w: 10.5, d: 13, floors: 5, accent: 0xd98a2b, x: -14.2, z: -21 },
      { w: 9.5, d: 11, floors: 4, accent: 0x6b8e4e, x: 13.8, z: -23 },
    ];
    for (const b of buildings) {
      const bldg = createCityBuildingGroup(b.w, b.d, b.floors, b.accent, this.mats);
      bldg.position.set(b.x, groundHeightAt(b.x, b.z) - 0.35, b.z);
      this.scene.add(bldg);
    }
  }

  private buildOcean(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(520, 520, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geo, this.mats.water);
    water.position.y = -0.65;
    water.receiveShadow = true;
    this.scene.add(water);
    return water;
  }

  private populateWorldProps() {
    const addNode = (
      id: string,
      kind: ResourceNodeState['kind'],
      x: number,
      z: number,
      scale = 1,
      forceYOffset = 0
    ) => {
      const y = groundHeightAt(x, z) + forceYOffset;
      if (y < -0.1) return;
      let group: THREE.Group;
      let maxHp = 100;
      if (kind === 'pine') {
        group = createPineTreeGroup(this.mats);
        maxHp = 90;
      } else if (kind === 'snow_pine') {
        group = createSnowPineGroup(this.mats);
        maxHp = 95;
      } else if (kind === 'cactus') {
        group = createCactusGroup(this.mats);
        maxHp = 65;
      } else if (kind === 'scrap_barrel') {
        group = createScrapBarrelGroup(this.mats);
        maxHp = 45;
      } else if (kind === 'loot_crate') {
        group = createCrateGroup(this.mats);
        maxHp = 40;
      } else {
        group = createOreNodeGroup(
          kind === 'stone_ore' || kind === 'metal_ore' || kind === 'sulfur_ore'
            ? kind
            : 'stone_ore',
          this.mats
        );
        maxHp = 110;
      }
      group.position.set(x, y, z);
      group.scale.setScalar(scale);
      group.rotation.y = kind === 'loot_crate' ? 0 : ((x * 13 + z * 7) % 628) / 100;
      this.scene.add(group);

      this.resourceNodes.push({
        state: { id, kind, x, y, z, hp: maxHp, maxHp, respawnAt: null },
        group,
        hitFlash: 0,
        baseScale: scale,
      });
    };

    // Military Supply Crates (openable with E button!) along boulevard & Rust Dome
    addNode('node-crate-1', 'loot_crate', 2.2, 4.6, 1.0, 0.09);
    addNode('node-crate-2', 'loot_crate', -5.9, -6.5, 1.0, 0.2);
    addNode('node-crate-3', 'loot_crate', 5.9, -15.0, 1.0, 0.2);
    addNode('node-crate-4', 'loot_crate', -5.9, -27.5, 1.0, 0.2);
    addNode('node-crate-5', 'loot_crate', 3.4, -36.0, 1.0, 0.09);
    addNode('node-crate-dome-1', 'loot_crate', -4.2, -41.5, 1.0, 0.05);
    addNode('node-crate-dome-2', 'loot_crate', 4.8, -43.0, 1.0, 0.05);

    // Immediate outer-road forest trees, near-edge biome nodes, ore & barrels
    addNode('node-pine-1', 'pine', -11, 9, 1.05);
    addNode('node-pine-2', 'pine', -18, 22, 1.15);
    addNode('node-cactus-near-1', 'cactus', 23, 5, 1.1);
    addNode('node-cactus-near-2', 'cactus', 28, -4, 1.0);
    addNode('node-snowpine-near-1', 'snow_pine', -25, -24, 1.1);
    addNode('node-snowpine-near-2', 'snow_pine', 24, -26, 1.05);
    addNode('node-stone-1', 'stone_ore', 9.5, 11.5, 1.0);
    addNode('node-metal-1', 'metal_ore', -10.5, 13.5, 1.0);
    addNode('node-barrel-1', 'scrap_barrel', 5.5, 2.0, 1.0, 0.2);
    addNode('node-barrel-2', 'scrap_barrel', -5.5, -13.0, 1.0, 0.2);
    addNode('node-barrel-dome', 'scrap_barrel', -3.5, -45.0, 1.0, 0.05);

    // Biome-aware ring of Redwood Forest, Scorched Desert Cacti, Arctic Snow Pines, Ores & Crates
    for (let i = 0; i < 64; i++) {
      const ang = (i * Math.PI * 2) / 64 + (i % 3) * 0.12;
      const rad = 22 + ((i * 19) % 58);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.abs(x) < 21 && z > -55 && z < 17) continue;

      const biome = biomeAt(x, z);
      let kind: ResourceNodeState['kind'];
      if (biome === 'desert') {
        kind =
          i % 4 === 0
            ? 'sulfur_ore'
            : i % 6 === 0
            ? 'stone_ore'
            : i % 11 === 0
            ? 'scrap_barrel'
            : 'cactus';
      } else if (biome === 'snow') {
        kind =
          i % 4 === 0
            ? 'metal_ore'
            : i % 7 === 0
            ? 'stone_ore'
            : i % 10 === 0
            ? 'loot_crate'
            : 'snow_pine';
      } else {
        kind =
          i % 5 === 0
            ? 'stone_ore'
            : i % 7 === 0
            ? 'metal_ore'
            : i % 11 === 0
            ? 'sulfur_ore'
            : i % 13 === 0
            ? 'loot_crate'
            : i % 9 === 0
            ? 'scrap_barrel'
            : 'pine';
      }
      const scale = kind === 'loot_crate' ? 1.0 : 0.88 + (i % 4) * 0.11;
      addNode(`node-ring-${i}`, kind, x, z, scale);
    }
  }

  private spawnEnemies() {
    const defs: Array<{
      id: string;
      archetype: 'wolf' | 'raider' | 'juggernaut' | 'scientist';
      x: number;
      z: number;
    }> = [
      { id: 'enemy-wolf-1', archetype: 'wolf', x: -24, z: -12 },
      { id: 'enemy-wolf-2', archetype: 'wolf', x: 25, z: 12 },
      { id: 'enemy-scientist-1', archetype: 'scientist', x: 1.5, z: -38 },
      { id: 'enemy-scientist-2', archetype: 'scientist', x: -19, z: -18 },
      { id: 'enemy-raider-1', archetype: 'raider', x: 2.5, z: -26 },
      { id: 'enemy-raider-2', archetype: 'raider', x: 34, z: 14 },
      { id: 'enemy-jugger-1', archetype: 'juggernaut', x: -28, z: -36 },
      { id: 'enemy-jugger-2', archetype: 'juggernaut', x: 0, z: -56 },
    ];

    for (const d of defs) {
      const y = groundHeightAt(d.x, d.z);
      const group = createEnemyGroup(d.archetype);
      group.add(createContactShadowMesh(this.mats, d.archetype === 'juggernaut' ? 1.05 : 0.72));
      group.position.set(d.x, y, d.z);
      this.scene.add(group);

      const ringGeo = new THREE.RingGeometry(0.95, 1.22, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color:
          d.archetype === 'juggernaut'
            ? 0xff3b2f
            : d.archetype === 'scientist'
            ? 0x4ad4ff
            : 0xffaa22,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
      telegraphRing.position.y = 0.08;
      group.add(telegraphRing);

      const maxHp =
        d.archetype === 'juggernaut'
          ? 220
          : d.archetype === 'scientist'
          ? 135
          : d.archetype === 'raider'
          ? 110
          : 75;
      this.enemies.push({
        id: d.id,
        archetype: d.archetype,
        group,
        hp: maxHp,
        maxHp,
        x: d.x,
        y,
        z: d.z,
        vx: 0,
        vz: 0,
        yaw: 0,
        state: 'patrol',
        stateTimer: 0,
        hitFlash: 0,
        telegraphRing,
        eloValue:
          d.archetype === 'juggernaut'
            ? 1650
            : d.archetype === 'scientist'
            ? 1520
            : d.archetype === 'raider'
            ? 1400
            : 1180,
      });
    }
  }

  public setPhase(nextPhase: GamePhase) {
    const prev = this.phase;
    this.phase = nextPhase;

    if (nextPhase === 'playing') {
      if (prev === 'gameover') {
        this.resetPlayerRun(false);
      } else if (prev === 'title') {
        this.resetPlayerRun(true);
      }
      this.keysHeld.clear();
      this.pointerDown = false;
      this.actionKeyHeld = false;
      this.isDraggingLook = false;
      this.viewModelPivot.visible = this.camBlend < 0.45;
      this.localAvatar.visible = this.camBlend > 0.15;
    } else {
      this.keysHeld.clear();
      this.pointerDown = false;
      this.actionKeyHeld = false;
      this.isDraggingLook = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
      if (nextPhase === 'title') {
        this.viewModelPivot.visible = false;
        this.localAvatar.visible = false;
      }
    }
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (this.isSoftwareGl) {
      this.camBlend = mode === 'third' ? 1 : 0;
    }
    this.localAvatar.visible = this.phase === 'playing' && this.camBlend > 0.15;
    this.viewModelPivot.visible = this.phase === 'playing' && this.camBlend < 0.45;
    this.hudEmitAccum = 1;
    this.emitHudSnapshot();
    this.callbacks.onCameraModeChange?.(mode);
  }

  public toggleCameraMode(): CameraMode {
    const next: CameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    this.setCameraMode(next);
    return next;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public setKeyBindings(bindings: KeyBindingsConfig) {
    this.keyBindings = { ...DEFAULT_KEY_BINDINGS, ...bindings };
  }

  public spawnRandomly() {
    const spot = pickRandomIslandSpawn();
    this.playerPos.set(spot.x, spot.y, spot.z);
    this.camSmoothPos.copy(this.playerPos);
    this.playerVel.set(0, 0, 0);
    this.yaw = spot.yaw;
    this.pitch = -0.05;
    this.recoilPitch = 0;
    this.grounded = true;
    this.emitHudSnapshot();
  }

  private resetPlayerRun(ignoreAnchor = false) {
    this.hp = this.maxHp;
    this.hunger = 95;
    this.thirst = 90;
    this.rads = 0;
    this.timeSurvivedSec = 0;
    if (!ignoreAnchor && this.respawnAnchor) {
      const spawnX = this.respawnAnchor.x;
      const spawnZ = this.respawnAnchor.z;
      this.playerPos.set(spawnX, groundHeightAt(spawnX, spawnZ), spawnZ);
      this.camSmoothPos.copy(this.playerPos);
      this.playerVel.set(0, 0, 0);
      this.yaw = 0;
      this.pitch = -0.05;
      this.recoilPitch = 0;
      return;
    }
    this.spawnRandomly();
  }

  public syncWorldTime(worldTimeSec: number) {
    this.worldTimeSec = worldTimeSec;
  }

  public setBuildingsFromServer(pieces: BuildingPiece[]) {
    const incomingIds = new Set(pieces.map((p) => p.id));
    for (const [id, entry] of this.buildingGroups.entries()) {
      if (!incomingIds.has(id)) {
        this.scene.remove(entry.group);
        this.buildingGroups.delete(id);
      }
    }
    for (const p of pieces) {
      this.upsertBuildingPiece(p);
    }
  }

  public upsertBuildingPiece(piece: BuildingPiece) {
    const existing = this.buildingGroups.get(piece.id);
    if (existing) {
      if (existing.piece.tier === piece.tier) {
        existing.piece = piece;
        return;
      }
      this.scene.remove(existing.group);
      this.buildingGroups.delete(piece.id);
    }
    const group = createBuildingPieceGroup(piece.type, piece.tier, this.mats);
    group.position.set(piece.x, piece.y, piece.z);
    group.rotation.y = piece.rotationY;
    group.userData.buildingId = piece.id;
    this.scene.add(group);
    this.buildingGroups.set(piece.id, { piece, group });
  }

  public removeBuildingPiece(buildingId: string) {
    const entry = this.buildingGroups.get(buildingId);
    if (entry) {
      this.scene.remove(entry.group);
      this.buildingGroups.delete(buildingId);
    }
  }

  public setRemotePlayers(players: RemotePlayer[]) {
    const ids = new Set(players.map((p) => p.id));
    for (const [id, entry] of this.remotePlayerGroups.entries()) {
      if (!ids.has(id)) {
        this.scene.remove(entry.group);
        this.remotePlayerGroups.delete(id);
      }
    }
    for (const p of players) {
      this.upsertRemotePlayer(p);
    }
  }

  public upsertRemotePlayer(player: RemotePlayer) {
    if (player.id === 'player-local') return;
    const existing = this.remotePlayerGroups.get(player.id);
    if (existing) {
      existing.data = player;
      return;
    }
    const accent = 0xcd412b;
    const group = createSurvivorAvatarGroup(accent);
    group.add(createContactShadowMesh(this.mats, 0.72));
    group.position.set(player.x, player.y, player.z);
    group.rotation.y = player.yaw;
    this.scene.add(group);
    this.remotePlayerGroups.set(player.id, { data: player, group });
  }

  public removeRemotePlayer(playerId: string) {
    const entry = this.remotePlayerGroups.get(playerId);
    if (entry) {
      this.scene.remove(entry.group);
      this.remotePlayerGroups.delete(playerId);
    }
  }

  public applyAuthoritativeCorrection(x: number, y: number, z: number) {
    if (this.adminFlyMode) return;
    this.playerPos.set(x, y, z);
    this.camSmoothPos.set(x, y, z);
    this.playerVel.set(0, 0, 0);
  }

  public setAdminGodMode(enabled: boolean) {
    this.adminGodMode = enabled;
    if (enabled) {
      this.hp = this.maxHp;
      this.hunger = 100;
      this.thirst = 100;
      this.rads = 0;
      this.hurtFlash = 0;
    }
    this.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public setAdminFlyMode(enabled: boolean) {
    this.adminFlyMode = enabled;
    if (enabled) {
      this.playerVel.y = Math.max(0, this.playerVel.y);
      this.grounded = false;
    }
    this.audio.playUiClick();
    this.emitHudSnapshot();
  }

  public adminSpawnItem(itemId: ToolId, name: string, amount: number, roleHint: string) {
    const res = grantSpawnedItemToHotbar(
      this.hotbar,
      this.activeSlotIndex,
      { itemId, name, roleHint },
      amount
    );
    this.hotbar = res.nextHotbar;
    this.activeSlotIndex = res.targetSlotIndex;
    this.audio.playCraftComplete();
    this.refreshViewModel();
    this.callbacks.onHotbarChange([...this.hotbar], this.activeSlotIndex);
    this.emitHudSnapshot();
  }

  public adminSpawnResources(delta: Partial<ResourceBag>) {
    this.adjustResources(delta);
    this.audio.playCraftComplete();
  }

  public selectSlot(index: number) {
    if (index < 0 || index >= this.hotbar.length) return;
    if (this.activeSlotIndex !== index && this.phase === 'playing') {
      this.audio.playUiClick();
    }
    this.activeSlotIndex = index;
    this.refreshViewModel();
    this.callbacks.onHotbarChange([...this.hotbar], this.activeSlotIndex);
  }

  public setEmoteWheelOpen(open: boolean) {
    this.emoteWheelOpen = open;
    if (open) {
      this.pointerDown = false;
      this.isDraggingLook = false;
      if (document.pointerLockElement === this.renderer.domElement && document.exitPointerLock) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore
        }
      }
    }
  }

  public playEmote(emote: EmoteId) {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const spec = EMOTE_OPTIONS.find((o) => o.id === emote);
    this.activeEmote = emote;
    this.emoteElapsed = 0;
    this.emoteDuration = spec?.durationSec ?? 3.0;
    if (emote === 'dance') {
      this.audio.playCraftComplete();
      this.spawnParticleBurst(this.playerPos.x, this.playerPos.y + 1.4, this.playerPos.z, 0x4ad4ff, 10);
    } else {
      this.audio.playUiClick();
    }
    this.callbacks.onEmoteTriggered?.(emote);
    this.emitHudSnapshot();
  }

  public cancelEmote() {
    if (!this.activeEmote) return;
    this.activeEmote = null;
    this.emoteElapsed = 0;
    this.emoteDuration = 0;
    this.emitHudSnapshot();
  }

  public setRemoteEmote(playerId: string, emote: EmoteId) {
    const spec = EMOTE_OPTIONS.find((o) => o.id === emote);
    this.remoteEmotes.set(playerId, {
      emote,
      elapsed: 0,
      duration: spec?.durationSec ?? 3.0,
    });
  }

  public cycleBuildPiece(delta = 1) {
    this.buildPieceIndex =
      (this.buildPieceIndex + delta + BUILD_PIECE_ORDER.length) % BUILD_PIECE_ORDER.length;
  }

  public craftItem(cost: Partial<ResourceBag>, itemId: ToolId, name: string, amount: number, roleHint: string): boolean {
    const next = deductResources(this.resources, cost);
    if (!next) return false;
    this.resources = next;
    this.callbacks.onResourcesChange({ ...this.resources });

    const existing = this.hotbar.find((s) => s.itemId === itemId);
    if (existing) {
      existing.count += amount;
    } else {
      const empty = this.hotbar.find((s) => !s.itemId);
      if (empty) {
        empty.itemId = itemId;
        empty.name = name;
        empty.count = amount;
        empty.roleHint = roleHint;
      } else {
        this.hotbar[this.activeSlotIndex] = {
          slot: this.activeSlotIndex,
          itemId,
          name,
          count: amount,
          roleHint,
        };
      }
    }
    this.audio.playCraftComplete();
    this.refreshViewModel();
    this.callbacks.onHotbarChange([...this.hotbar], this.activeSlotIndex);
    return true;
  }

  public adjustResources(delta: Partial<ResourceBag>): ResourceBag {
    const next = { ...this.resources };
    for (const [k, v] of Object.entries(delta)) {
      const key = k as keyof ResourceBag;
      next[key] = Math.max(0, Math.round((next[key] ?? 0) + (v ?? 0)));
    }
    this.resources = next;
    this.callbacks.onResourcesChange({ ...this.resources });
    return this.resources;
  }

  public purchaseStoreItem(
    priceScrap: number,
    grantItem?: { itemId: ToolId; name: string; amount: number; roleHint: string },
    grantResources?: Partial<ResourceBag>,
    vitalBoost?: { hp?: number; hunger?: number; thirst?: number }
  ): boolean {
    if (this.resources.scrap < priceScrap) return false;
    this.resources = {
      ...this.resources,
      scrap: this.resources.scrap - priceScrap,
    };

    if (grantResources) {
      for (const [k, v] of Object.entries(grantResources)) {
        const key = k as keyof ResourceBag;
        this.resources[key] = Math.max(0, (this.resources[key] ?? 0) + (v ?? 0));
      }
    }
    this.callbacks.onResourcesChange({ ...this.resources });

    if (vitalBoost) {
      if (vitalBoost.hp) this.hp = Math.min(this.maxHp, this.hp + vitalBoost.hp);
      if (vitalBoost.hunger) this.hunger = Math.min(100, this.hunger + vitalBoost.hunger);
      if (vitalBoost.thirst) this.thirst = Math.min(100, this.thirst + vitalBoost.thirst);
    }

    if (grantItem) {
      const existing = this.hotbar.find((s) => s.itemId === grantItem.itemId);
      if (existing) {
        existing.count += grantItem.amount;
      } else {
        const empty = this.hotbar.find((s) => !s.itemId);
        if (empty) {
          empty.itemId = grantItem.itemId;
          empty.name = grantItem.name;
          empty.count = grantItem.amount;
          empty.roleHint = grantItem.roleHint;
        } else {
          this.hotbar[this.activeSlotIndex] = {
            slot: this.activeSlotIndex,
            itemId: grantItem.itemId,
            name: grantItem.name,
            count: grantItem.amount,
            roleHint: grantItem.roleHint,
          };
        }
      }
      this.refreshViewModel();
      this.callbacks.onHotbarChange([...this.hotbar], this.activeSlotIndex);
    }

    this.audio.playCraftComplete();
    return true;
  }

  public setCombatMode(mode: CombatRuleset) {
    this.combatMode = mode;
    this.emitHudSnapshot();
  }

  public applyGraphicsConfig(
    cfg: Pick<
      CustomInstructionsConfig,
      'graphicsPreset' | 'resolutionScale' | 'shadowQuality' | 'fov'
    > &
      Partial<
        Pick<
          CustomInstructionsConfig,
          'cameraMode' | 'combatMode' | 'keyBindings' | 'masterVolume' | 'sfxVolume' | 'ambientVolume'
        >
      >
  ) {
    const params = computeRenderSettings(
      cfg,
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      this.isSoftwareGl
    );

    this.baseFov = params.fov;
    if (this.camera.fov !== params.fov) {
      this.currentFov = params.fov;
      this.camera.fov = params.fov;
      this.camera.updateProjectionMatrix();
    }

    this.renderer.toneMappingExposure = params.toneMappingExposure;
    this.renderer.setPixelRatio(params.pixelRatio);

    if (!this.isSoftwareGl) {
      const shadowChanged =
        this.renderer.shadowMap.enabled !== params.shadowsEnabled ||
        this.sunLight.shadow.mapSize.width !== params.shadowMapSize;
      this.renderer.shadowMap.enabled = params.shadowsEnabled;
      this.sunLight.castShadow = params.shadowsEnabled;
      if (shadowChanged) {
        this.sunLight.shadow.mapSize.set(params.shadowMapSize, params.shadowMapSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
        this.renderer.shadowMap.needsUpdate = true;
      }
    }

    if (cfg.cameraMode) {
      this.cameraMode = cfg.cameraMode;
    }
    if (cfg.combatMode) {
      this.combatMode = cfg.combatMode;
    }
    if (cfg.keyBindings) {
      this.setKeyBindings(cfg.keyBindings);
    }
    this.audio.setVolumes({
      masterVolume: cfg.masterVolume,
      sfxVolume: cfg.sfxVolume,
      ambientVolume: cfg.ambientVolume,
    });

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setPixelRatio(params.pixelRatio);
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
  }

  private refreshViewModel() {
    const active = this.hotbar[this.activeSlotIndex]?.itemId ?? null;
    if (active !== this.currentViewModelId) {
      if (this.currentViewModel) {
        this.viewModelPivot.remove(this.currentViewModel);
        this.currentViewModel = null;
      }
      this.currentViewModelId = active;
      if (active) {
        this.currentViewModel = createFirstPersonToolGroup(active, this.mats);
        this.viewModelPivot.add(this.currentViewModel);
      }
    }

    if (active !== this.localHandToolId) {
      const mount = this.localAvatar.getObjectByName('handMount');
      if (mount) {
        if (this.localHandTool) {
          mount.remove(this.localHandTool);
          this.localHandTool = null;
        }
        this.localHandToolId = active;
        if (active) {
          this.localHandTool = createFirstPersonToolGroup(active, this.mats);
          this.localHandTool.scale.setScalar(0.85);
          mount.add(this.localHandTool);
        }
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (this.phase !== 'playing') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    this.audio.unlock();

    if (!this.keysHeld.has(e.code)) {
      if (e.code === this.keyBindings.jump) {
        this.jumpBufferTimer = 0.12;
      }
      if (e.code >= 'Digit1' && e.code <= 'Digit6') {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        this.selectSlot(idx);
      }
      if (e.code === this.keyBindings.buildMode) {
        const planIdx = this.hotbar.findIndex((s) => s.itemId === 'building_plan');
        if (planIdx >= 0) {
          this.selectSlot(this.activeSlotIndex === planIdx ? 0 : planIdx);
        }
      }
      if (e.code === 'KeyH') {
        const hamIdx = this.hotbar.findIndex((s) => s.itemId === 'hammer');
        if (hamIdx >= 0) this.selectSlot(hamIdx);
      }
      if (e.code === this.keyBindings.cycleBuild) {
        this.cycleBuildPiece(1);
      }
      if (e.code === this.keyBindings.toggleCamera) {
        this.toggleCameraMode();
      }
      if (e.code === this.keyBindings.actionFire) {
        this.actionKeyHeld = true;
        this.triggerActionOrFire();
      }
    }
    this.keysHeld.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent) {
    this.keysHeld.delete(e.code);
    if (e.code === this.keyBindings.actionFire) {
      this.actionKeyHeld = false;
    }
    if (e.code === this.keyBindings.jump && this.playerVel.y > 0) {
      this.playerVel.y *= 0.45;
    }
  }

  private handleWindowBlur() {
    this.keysHeld.clear();
    this.pointerDown = false;
    this.actionKeyHeld = false;
    this.isDraggingLook = false;
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.phase !== 'playing' || this.emoteWheelOpen) return;
    if (document.pointerLockElement === this.renderer.domElement || this.isDraggingLook) {
      if (Math.abs(e.movementX) > 220 || Math.abs(e.movementY) > 220) return;
      const dx = THREE.MathUtils.clamp(e.movementX, -65, 65);
      const dy = THREE.MathUtils.clamp(e.movementY, -65, 65);
      const sens = 0.0022;
      this.yaw -= dx * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens, -1.25, 1.15);
    }
  }

  private handleMouseDown(e: MouseEvent) {
    if (this.phase !== 'playing' || this.emoteWheelOpen) return;
    this.audio.unlock();
    if (e.button === 0) {
      this.pointerDown = true;
      this.triggerActionOrFire();
      if (
        document.pointerLockElement !== this.renderer.domElement &&
        typeof this.renderer.domElement.requestPointerLock === 'function'
      ) {
        try {
          const maybePromise = this.renderer.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Headless fallback
        }
      }
    } else if (e.button === 2) {
      this.isDraggingLook = true;
    }
  }

  private handleMouseUp() {
    this.pointerDown = false;
    this.isDraggingLook = false;
  }

  private handleWheel(e: WheelEvent) {
    if (this.phase !== 'playing' || this.emoteWheelOpen) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    this.audio.unlock();

    const dy = e.deltaY !== 0 ? e.deltaY : e.deltaX;
    if (dy === 0) return;

    if (e.ctrlKey || e.altKey || this.isDraggingLook) {
      this.thirdPersonDist = adjustThirdPersonZoom(this.thirdPersonDist, dy);
      return;
    }

    const activeItem = this.hotbar[this.activeSlotIndex]?.itemId;
    if (e.shiftKey && activeItem === 'building_plan') {
      this.cycleBuildPiece(dy > 0 ? 1 : -1);
      this.audio.playUiClick();
      this.emitHudSnapshot();
      return;
    }

    const nextSlot = stepHotbarIndex(this.activeSlotIndex, dy, this.hotbar.length);
    if (nextSlot !== this.activeSlotIndex) {
      this.selectSlot(nextSlot);
    }
  }

  private handleResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
  }

  private findNearbyLootable(maxDist: number): ActiveResourceNode | null {
    let best: ActiveResourceNode | null = null;
    let bestDist = maxDist;
    for (const node of this.resourceNodes) {
      if (node.state.respawnAt !== null) continue;
      if (node.state.kind !== 'loot_crate' && node.state.kind !== 'scrap_barrel') continue;
      const d = Math.hypot(node.state.x - this.playerPos.x, node.state.z - this.playerPos.z);
      if (d <= bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  public triggerActionOrFire() {
    if (this.phase !== 'playing') return;
    const nearbyLoot = this.findNearbyLootable(4.6);
    if (nearbyLoot) {
      this.damageResourceNode(nearbyLoot, 100);
      this.attackCooldown = 0.25;
      return;
    }
    this.performPrimaryAction();
  }

  private consumeActiveSlotCharge() {
    const active = this.hotbar[this.activeSlotIndex];
    if (!active || active.count <= 0) return;
    active.count -= 1;
    if (active.count <= 0) {
      active.itemId = null;
      active.name = 'Empty';
      this.refreshViewModel();
    }
    this.callbacks.onHotbarChange([...this.hotbar], this.activeSlotIndex);
  }

  private useMedicalItem(kind: 'bandage' | 'syringe'): boolean {
    const active = this.hotbar[this.activeSlotIndex];
    if (active?.itemId !== kind || active.count <= 0) return false;
    if (this.hp >= this.maxHp && (kind !== 'syringe' || this.rads <= 0)) return false;

    this.hp = Math.min(this.maxHp, this.hp + (kind === 'syringe' ? 45 : 35));
    if (kind === 'syringe') {
      this.rads = Math.max(0, this.rads - 20);
    }
    this.consumeActiveSlotCharge();
    if (kind === 'syringe') {
      this.audio.playSyringeHeal();
    } else {
      this.audio.playCraftComplete();
    }
    return true;
  }

  public performPrimaryAction() {
    if (this.phase !== 'playing' || this.attackCooldown > 0) return;
    if (this.activeEmote) {
      this.cancelEmote();
    }

    const activeSlot = this.hotbar[this.activeSlotIndex];
    const tool = activeSlot?.itemId ?? 'rock';
    this.toolSwingAnim = 1.0;

    if (tool === 'bandage' || tool === 'syringe') {
      this.useMedicalItem(tool);
      this.attackCooldown = 0.4;
      return;
    }

    if (tool === 'campfire' || tool === 'furnace' || tool === 'sleeping_bag') {
      const aheadX = this.playerPos.x - Math.sin(this.yaw) * 3.0;
      const aheadZ = this.playerPos.z - Math.cos(this.yaw) * 3.0;
      const py = groundHeightAt(aheadX, aheadZ);
      if (tool === 'campfire') {
        const cf = createCampfireGroup(this.mats);
        cf.position.set(aheadX, py, aheadZ);
        this.scene.add(cf);
      } else if (tool === 'furnace') {
        const fur = createFurnaceGroup(this.mats);
        fur.position.set(aheadX, py, aheadZ);
        this.scene.add(fur);
        const fLight = new THREE.PointLight(0xff6b24, 2.2, 12, 1.8);
        fLight.position.set(aheadX, py + 0.8, aheadZ);
        this.scene.add(fLight);
        this.activeFurnaces.push({ x: aheadX, z: aheadZ, light: fLight });
      } else {
        const bag = createSleepingBagGroup(this.mats);
        bag.position.set(aheadX, py, aheadZ);
        bag.rotation.y = this.yaw;
        this.scene.add(bag);
        this.respawnAnchor = { x: aheadX, z: aheadZ };
      }
      this.audio.playBuildPlace();
      this.spawnParticleBurst(aheadX, py + 0.4, aheadZ, 0xd9a76a, 10);
      this.consumeActiveSlotCharge();
      this.attackCooldown = 0.45;
      return;
    }

    if (tool === 'building_plan') {
      const pieceType = BUILD_PIECE_ORDER[this.buildPieceIndex];
      const cost = BUILDING_PLACE_COST[pieceType];
      const nextBag = deductResources(this.resources, cost);
      if (!nextBag) {
        this.audio.playHurt();
        this.attackCooldown = 0.25;
        return;
      }
      const aheadX = this.playerPos.x - Math.sin(this.yaw) * 4.2;
      const aheadZ = this.playerPos.z - Math.cos(this.yaw) * 4.2;
      const snapped = snapBuildingPosition(aheadX, aheadZ, pieceType, this.yaw);

      this.resources = nextBag;
      this.structuresBuilt += 1;
      this.callbacks.onResourcesChange({ ...this.resources });
      this.audio.playBuildPlace();
      this.spawnParticleBurst(snapped.x, snapped.y + 0.5, snapped.z, 0xd9a76a, 10);

      const id = `bld-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`;
      this.upsertBuildingPiece({
        id,
        serverId: 'local',
        ownerId: 'local',
        ownerName: 'You',
        type: pieceType,
        tier: 'twig',
        ...snapped,
        hp: 50,
        maxHp: 50,
        createdAt: Date.now(),
      });
      this.callbacks.onPlaceBuilding({ id, type: pieceType, ...snapped });
      this.attackCooldown = 0.28;
      return;
    }

    if (tool === 'hammer') {
      const target = this.findAimedBuilding(7.5 + this.camBlend * 3.5);
      if (target) {
        const nextTier = nextBuildingTier(target.piece.tier);
        if (nextTier) {
          const cost = BUILDING_UPGRADE_COST[nextTier];
          const nextBag = deductResources(this.resources, cost);
          if (nextBag) {
            this.resources = nextBag;
            this.callbacks.onResourcesChange({ ...this.resources });
            this.audio.playBuildUpgrade();
            this.spawnParticleBurst(target.piece.x, target.piece.y + 1, target.piece.z, 0x70c7ff, 12);
            this.callbacks.onUpgradeBuilding(target.piece.id);
          } else {
            this.audio.playHurt();
          }
        }
      }
      this.attackCooldown = 0.3;
      return;
    }

    // Combat / Gather / Muzzle Flash & Bullet Tracer
    const isRanged = tool === 'bow' || tool === 'rifle';
    this.attackCooldown = tool === 'rifle' ? 0.16 : tool === 'bow' ? 0.5 : 0.34;
    if (tool === 'rifle') {
      this.audio.playShootRifle();
      this.trauma = Math.min(0.28, this.trauma + 0.08);
      this.recoilPitch = Math.min(0.065, this.recoilPitch + 0.022);
      const muzzleX = this.playerPos.x - Math.sin(this.yaw) * 1.1;
      const muzzleY = this.playerPos.y + 1.45;
      const muzzleZ = this.playerPos.z - Math.cos(this.yaw) * 1.1;
      this.muzzleFlashLight.position.set(muzzleX, muzzleY + 0.15, muzzleZ);
      this.muzzleFlashLight.intensity = 7.5;
      this.muzzleFlashTimer = 0.055;
      this.spawnParticleBurst(muzzleX, muzzleY, muzzleZ, 0xffd269, 6);
    } else if (tool === 'bow') {
      this.audio.playShootBow();
      this.recoilPitch = Math.min(0.04, this.recoilPitch + 0.012);
    }

    const range = (isRanged ? 48 : 5.2) + this.camBlend * 4.0;
    _raycaster.setFromCamera(_ndcCenter, this.camera);

    let hitEnemy: ActiveEnemy | null = null;
    let bestEnemyDist = range;
    for (const enemy of this.enemies) {
      if (enemy.state === 'ko') continue;
      _vec3A.set(enemy.x, enemy.y + 1.0, enemy.z);
      const dist = _vec3A.distanceTo(this.camera.position);
      if (dist > bestEnemyDist) continue;
      _vec3B.subVectors(_vec3A, this.camera.position).normalize();
      const camDir = this.camera.getWorldDirection(_vec3C);
      const rayDist = _raycaster.ray.distanceToPoint(_vec3A);
      if (rayDist < 1.1 && camDir.dot(_vec3B) > 0.7) {
        bestEnemyDist = dist;
        hitEnemy = enemy;
      }
    }

    if (isRanged) {
      const tracerStartX = this.playerPos.x - Math.sin(this.yaw) * 0.95;
      const tracerStartY = this.playerPos.y + 1.48;
      const tracerStartZ = this.playerPos.z - Math.cos(this.yaw) * 0.95;
      const tracerLen = hitEnemy ? Math.max(2, bestEnemyDist) : 28;
      const camDir = this.camera.getWorldDirection(_vec3C);
      _vec3A.set(tracerStartX, tracerStartY, tracerStartZ);
      _vec3B.copy(_vec3A).addScaledVector(camDir, tracerLen);
      this.tracerMesh.position.copy(_vec3A).lerp(_vec3B, 0.5);
      this.tracerMesh.scale.set(1, 1, tracerLen);
      this.tracerMesh.lookAt(_vec3B);
      this.tracerMesh.visible = true;
      (this.tracerMesh.material as THREE.MeshBasicMaterial).color.setHex(
        tool === 'rifle' ? 0xffe28a : 0xd9a76a
      );
      this.tracerTimer = 0.065;
    }

    if (hitEnemy) {
      const dmg = tool === 'rifle' ? 38 : tool === 'bow' ? 46 : tool === 'hatchet' ? 28 : 20;
      this.damageEnemy(hitEnemy, dmg);
      return;
    }

    if (!isRanged) {
      const node = this.findAimedNode(5.0 + this.camBlend * 3.8);
      if (node) {
        const isWoodNode =
          node.state.kind === 'pine' ||
          node.state.kind === 'snow_pine' ||
          node.state.kind === 'cactus';
        const gatherPower =
          (isWoodNode && tool === 'hatchet') || (!isWoodNode && tool === 'pickaxe') ? 42 : 20;
        this.damageResourceNode(node, gatherPower);
        return;
      }
      this.audio.playChop();
    }
  }

  private damageResourceNode(node: ActiveResourceNode, amount: number) {
    node.state.hp -= amount;
    node.hitFlash = 0.08;
    this.hitmarkerTimer = 0.1;
    this.audio.playHitmarker();

    const yieldScale = node.state.kind === 'pine' || node.state.kind === 'snow_pine' ? 1.2 : 1.0;
    const gained = Math.round(amount * 0.65 * yieldScale);

    if (node.state.kind === 'pine' || node.state.kind === 'snow_pine') {
      this.audio.playChop();
      this.resources.wood += gained;
      if (node.state.kind === 'snow_pine') {
        this.resources.cloth += 2;
      }
      this.spawnParticleBurst(
        node.state.x,
        node.state.y + 1.2,
        node.state.z,
        node.state.kind === 'snow_pine' ? 0xeef4f8 : 0x9b6b43,
        8
      );
    } else if (node.state.kind === 'cactus') {
      this.audio.playChop();
      this.resources.wood += Math.max(4, Math.round(gained * 0.6));
      this.resources.cloth += 4;
      this.thirst = Math.min(100, this.thirst + 10);
      this.spawnParticleBurst(node.state.x, node.state.y + 1.1, node.state.z, 0x5c8b43, 9);
    } else if (node.state.kind === 'stone_ore') {
      this.audio.playMine();
      this.resources.stone += gained;
      this.spawnParticleBurst(node.state.x, node.state.y + 0.8, node.state.z, 0xa2a6a8, 9);
    } else if (node.state.kind === 'metal_ore') {
      this.audio.playMine();
      this.resources.metal += Math.max(4, Math.round(gained * 0.7));
      this.resources.stone += 4;
      this.spawnParticleBurst(node.state.x, node.state.y + 0.8, node.state.z, 0xd48e54, 10);
    } else if (node.state.kind === 'sulfur_ore') {
      this.audio.playMine();
      this.resources.scrap += Math.max(3, Math.round(gained * 0.45));
      this.spawnParticleBurst(node.state.x, node.state.y + 0.8, node.state.z, 0xe8cc38, 10);
    } else if (node.state.kind === 'scrap_barrel') {
      this.audio.playMine();
      this.resources.scrap += 14;
      this.resources.cloth += 8;
      this.resources.metal += 8;
      this.spawnParticleBurst(node.state.x, node.state.y + 0.7, node.state.z, 0x4b87b8, 12);
    } else if (node.state.kind === 'loot_crate') {
      this.audio.playCrateOpen();
      this.resources.scrap += 25;
      this.resources.metal += 25;
      this.resources.wood += 20;
      this.resources.cloth += 15;
      this.hp = Math.min(this.maxHp, this.hp + 10);
      this.spawnParticleBurst(node.state.x, node.state.y + 0.9, node.state.z, 0xf5c542, 16);
    }

    this.resourcesGathered += gained;
    this.trauma = Math.min(0.45, this.trauma + 0.12);
    this.callbacks.onResourcesChange({ ...this.resources });

    if (node.state.hp <= 0) {
      node.state.respawnAt = performance.now() + 28_000;
      node.group.visible = false;
      this.hitstopTimer = 0.04;
      this.spawnParticleBurst(node.state.x, node.state.y + 1.1, node.state.z, 0xd9a76a, 18);
    }
  }

  private damageEnemy(enemy: ActiveEnemy, dmg: number) {
    enemy.hp -= dmg;
    enemy.hitFlash = 0.08;
    this.hitmarkerTimer = 0.14;
    this.audio.playHitmarker();
    this.trauma = Math.min(0.6, this.trauma + 0.18);
    this.hitstopTimer = 0.045;
    this.spawnParticleBurst(enemy.x, enemy.y + 1.1, enemy.z, 0xd93829, 14);

    _vec3A.set(enemy.x - this.playerPos.x, 0, enemy.z - this.playerPos.z).normalize();
    enemy.vx += _vec3A.x * 6;
    enemy.vz += _vec3A.z * 6;

    if (enemy.hp <= 0 && enemy.state !== 'ko') {
      enemy.state = 'ko';
      enemy.stateTimer = 0.45;
      this.hostilesEliminated += 1;
      this.resources.cloth += 10;
      this.resources.scrap += 18;
      this.callbacks.onResourcesChange({ ...this.resources });
      this.callbacks.onKillEnemyElo(enemy.eloValue);

      const victimName =
        enemy.archetype === 'juggernaut'
          ? 'Cobalt Juggernaut'
          : enemy.archetype === 'scientist'
          ? 'Cobalt Scientist'
          : enemy.archetype === 'raider'
          ? 'Scrap Raider'
          : 'Stalker Wolf';
      const activeTool = this.hotbar[this.activeSlotIndex]?.itemId ?? 'rock';
      this.callbacks.onPlayerDeathTelemetry?.(
        'You',
        victimName,
        weaponLabelForTool(activeTool),
        false
      );
    }
  }

  private findAimedNode(maxDist: number): ActiveResourceNode | null {
    const camDir = this.camera.getWorldDirection(_vec3C);
    let best: ActiveResourceNode | null = null;
    let bestScore = Infinity;

    for (const node of this.resourceNodes) {
      if (node.state.respawnAt !== null) continue;
      _vec3A.set(node.state.x, node.state.y + 0.9, node.state.z);
      const dist = _vec3A.distanceTo(this.camera.position);
      if (dist > maxDist) continue;
      _vec3B.subVectors(_vec3A, this.camera.position).normalize();
      const dot = camDir.dot(_vec3B);
      if (dot > 0.8 && dist < bestScore) {
        bestScore = dist;
        best = node;
      }
    }
    return best;
  }

  private findAimedBuilding(maxDist: number): { piece: BuildingPiece; group: THREE.Group } | null {
    const camDir = this.camera.getWorldDirection(_vec3C);
    let best: { piece: BuildingPiece; group: THREE.Group } | null = null;
    let bestDist = maxDist;

    for (const entry of this.buildingGroups.values()) {
      _vec3A.set(entry.piece.x, entry.piece.y + 0.8, entry.piece.z);
      const dist = _vec3A.distanceTo(this.camera.position);
      if (dist > bestDist) continue;
      _vec3B.subVectors(_vec3A, this.camera.position).normalize();
      if (camDir.dot(_vec3B) > 0.78) {
        bestDist = dist;
        best = entry;
      }
    }
    return best;
  }

  private spawnParticleBurst(x: number, y: number, z: number, hex: number, count: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particleCount;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = (Math.random() - 0.5) * 5.2;
      p.vy = 1.8 + Math.random() * 4.2;
      p.vz = (Math.random() - 0.5) * 5.2;
      p.maxLife = 0.35 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.size = 0.7 + Math.random() * 0.8;
      p.color.setHex(hex);
    }
  }

  private pollGamepad(dt: number) {
    const pads = navigator.getGamepads?.();
    if (!pads) {
      this.gamepadConnected = false;
      return;
    }
    const pad = Array.from(pads).find((p) => p && p.connected);
    if (!pad) {
      this.gamepadConnected = false;
      return;
    }
    this.gamepadConnected = true;

    const deadzone = 0.16;
    const rx = Math.abs(pad.axes[2] ?? 0) > deadzone ? pad.axes[2] : 0;
    const ry = Math.abs(pad.axes[3] ?? 0) > deadzone ? pad.axes[3] : 0;
    this.yaw -= rx * 2.2 * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch - ry * 1.6 * dt, -1.25, 1.15);

    const btn = (idx: number) => Boolean(pad.buttons[idx]?.pressed);
    const justBtn = (idx: number) => btn(idx) && !this.prevGamepadButtons[idx];

    if (justBtn(0)) this.jumpBufferTimer = 0.12;
    if (justBtn(2)) this.triggerActionOrFire();
    if (justBtn(3)) this.selectSlot((this.activeSlotIndex + 1) % this.hotbar.length);
    if (justBtn(1)) {
      const planIdx = this.hotbar.findIndex((s) => s.itemId === 'building_plan');
      if (planIdx >= 0) this.selectSlot(this.activeSlotIndex === planIdx ? 0 : planIdx);
    }
    if (justBtn(4)) this.cycleBuildPiece(-1);
    if (justBtn(5)) this.cycleBuildPiece(1);
    if (btn(7)) this.performPrimaryAction();

    this.prevGamepadButtons = pad.buttons.map((b) => b.pressed);
  }

  private getGamepadMoveAxes(): { x: number; y: number } {
    const pads = navigator.getGamepads?.();
    const pad = pads ? Array.from(pads).find((p) => p && p.connected) : undefined;
    if (!pad) return { x: 0, y: 0 };
    const dead = 0.16;
    const x = Math.abs(pad.axes[0] ?? 0) > dead ? pad.axes[0] : 0;
    const y = Math.abs(pad.axes[1] ?? 0) > dead ? pad.axes[1] : 0;
    return { x, y };
  }

  private updateDayNight(dt: number) {
    this.worldTimeSec = (this.worldTimeSec + dt) % 240;
    const dn = calculateDayNightState(this.worldTimeSec, 240);

    const phi = THREE.MathUtils.degToRad(90 - dn.sunElevationDeg);
    const theta = THREE.MathUtils.degToRad(dn.sunAzimuthDeg);
    _vec3A.setFromSphericalCoords(1, phi, theta);

    const skyUniforms = this.sky.material.uniforms;
    skyUniforms['sunPosition'].value.copy(_vec3A);

    // Snap sun shadow frustum to shadow-map texels around the player for crisp, shimmer-free shadows across all biomes
    const shadowSpan = 112;
    const texelStep = shadowSpan / Math.max(512, this.sunLight.shadow.mapSize.width || 2048);
    const snapX = Math.round(this.playerPos.x / texelStep) * texelStep;
    const snapZ = Math.round(this.playerPos.z / texelStep) * texelStep;

    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.position.copy(_vec3A).multiplyScalar(82);
    this.sunLight.position.x += snapX;
    this.sunLight.position.z += snapZ;
    this.sunLight.intensity = dn.sunIntensity;

    this.rimLight.position.copy(_vec3A).multiplyScalar(-60);
    this.rimLight.position.y = Math.max(18, Math.abs(this.rimLight.position.y));
    this.rimLight.position.add(this.playerPos);
    this.rimLight.target.position.copy(this.playerPos);
    this.rimLight.intensity = dn.isNight ? 0.35 : 0.58;

    const activeBiome = biomeAt(this.playerPos.x, this.playerPos.z);
    if (dn.phaseLabel === 'DAWN' || dn.phaseLabel === 'DUSK') {
      this.sunLight.color.setHex(0xffa76b);
    } else if (dn.phaseLabel === 'NIGHT') {
      this.sunLight.color.setHex(0x6d92c9);
    } else {
      this.sunLight.color.setHex(activeBiome === 'desert' ? 0xffe4b5 : 0xfff1d6);
    }
    this.ambientMoteMat.color.setHex(
      activeBiome === 'snow'
        ? 0xf2f8ff
        : activeBiome === 'desert'
        ? 0xf0c97d
        : activeBiome === 'forest'
        ? 0xb8dca2
        : 0xd8e0e6
    );

    this.hemiLight.intensity = dn.ambientIntensity;
    (this.stars.material as THREE.PointsMaterial).opacity = dn.isNight ? 0.85 : 0;

    for (const sl of this.streetLights) {
      sl.intensity = dn.isNight ? 3.5 : dn.phaseLabel === 'DUSK' || dn.phaseLabel === 'DAWN' ? 1.8 : 0.35;
    }

    const flicker = 2.1 + Math.sin(performance.now() * 0.014) * 0.55;
    this.campfireLight.intensity = dn.isNight ? flicker * 1.45 : flicker * 0.65;
    if (this.campfireFlame) {
      this.campfireFlame.scale.y = 0.85 + Math.sin(performance.now() * 0.02) * 0.25;
    }

    const activeTool = this.hotbar[this.activeSlotIndex]?.itemId;
    this.torchLight.intensity = this.phase === 'playing' && activeTool === 'torch' ? flicker * 1.25 : 0;
  }

  private updateGhostPreview() {
    const activeTool = this.hotbar[this.activeSlotIndex]?.itemId;
    if (this.phase !== 'playing' || activeTool !== 'building_plan') {
      if (this.ghostGroup) this.ghostGroup.visible = false;
      return;
    }

    const pieceType = BUILD_PIECE_ORDER[this.buildPieceIndex];
    if (this.ghostPieceType !== pieceType || !this.ghostGroup) {
      if (this.ghostGroup) this.scene.remove(this.ghostGroup);
      this.ghostGroup = createBuildingPieceGroup(pieceType, 'twig', this.mats);
      this.ghostGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).material = this.ghostMat;
          obj.castShadow = false;
          obj.receiveShadow = false;
        }
      });
      this.scene.add(this.ghostGroup);
      this.ghostPieceType = pieceType;
    }

    const aheadX = this.playerPos.x - Math.sin(this.yaw) * 4.2;
    const aheadZ = this.playerPos.z - Math.cos(this.yaw) * 4.2;
    const snapped = snapBuildingPosition(aheadX, aheadZ, pieceType, this.yaw);
    this.ghostGroup.visible = true;
    this.ghostGroup.position.set(snapped.x, snapped.y, snapped.z);
    this.ghostGroup.rotation.y = snapped.rotationY;
  }

  private updateEnemies(simDt: number) {
    let activeAttackers = 0;
    for (const e of this.enemies) {
      if (e.state === 'windup' || e.state === 'attack') activeAttackers++;
    }

    for (const e of this.enemies) {
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - simDt);
      }

      if (e.state === 'ko') {
        e.stateTimer -= simDt;
        e.group.rotation.x = THREE.MathUtils.damp(e.group.rotation.x, Math.PI / 2, 10, simDt);
        e.group.position.y = Math.max(groundHeightAt(e.x, e.z) - 0.3, e.group.position.y - simDt * 1.2);
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;
        if (e.stateTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          e.x = Math.cos(ang) * 44;
          e.z = Math.sin(ang) * 44;
          e.y = groundHeightAt(e.x, e.z);
          e.hp = e.maxHp;
          e.state = 'patrol';
          e.group.rotation.x = 0;
        }
        continue;
      }

      const dx = this.playerPos.x - e.x;
      const dz = this.playerPos.z - e.z;
      const dist = Math.hypot(dx, dz);

      if (this.phase !== 'playing') {
        e.yaw += simDt * 0.4;
        e.group.position.set(e.x, groundHeightAt(e.x, e.z), e.z);
        e.group.rotation.y = e.yaw;
        continue;
      }

      const aggroRange = e.archetype === 'juggernaut' ? 24 : e.archetype === 'scientist' ? 23 : 20;
      const desiredRange =
        e.archetype === 'raider' || e.archetype === 'scientist'
          ? 12.5
          : e.archetype === 'wolf'
          ? 2.1
          : 2.6;

      if (e.state === 'patrol') {
        e.stateTimer += simDt;
        e.yaw += Math.sin(e.stateTimer) * simDt * 0.5;
        e.x += Math.sin(e.yaw) * 1.4 * simDt;
        e.z += Math.cos(e.yaw) * 1.4 * simDt;
        const canAggro = !(this.combatMode === 'pve' && e.archetype === 'raider');
        if (canAggro && dist < aggroRange) {
          e.state = 'approach';
        }
      } else if (e.state === 'approach') {
        const targetYaw = Math.atan2(dx, dz);
        e.yaw = targetYaw;

        if (e.archetype === 'wolf') {
          const flankAngle = targetYaw + (dist > 5 ? 0.55 : 0);
          e.x += Math.sin(flankAngle) * 5.2 * simDt;
          e.z += Math.cos(flankAngle) * 5.2 * simDt;
        } else if (e.archetype === 'raider' || e.archetype === 'scientist') {
          const moveSign = dist > desiredRange + 1.5 ? 1 : dist < desiredRange - 2 ? -0.8 : 0;
          e.x += (dx / Math.max(0.1, dist)) * 3.8 * moveSign * simDt;
          e.z += (dz / Math.max(0.1, dist)) * 3.8 * moveSign * simDt;
        } else {
          e.x += (dx / Math.max(0.1, dist)) * 3.1 * simDt;
          e.z += (dz / Math.max(0.1, dist)) * 3.1 * simDt;
        }

        if (dist <= desiredRange + 1.2 && activeAttackers < this.attackTokens) {
          e.state = 'windup';
          e.stateTimer =
            e.archetype === 'juggernaut'
              ? 0.65
              : e.archetype === 'raider' || e.archetype === 'scientist'
              ? 0.55
              : 0.45;
          activeAttackers++;
          this.audio.playEnemyTelegraph();
        } else if (dist > aggroRange * 1.4) {
          e.state = 'patrol';
        }
      } else if (e.state === 'windup') {
        e.stateTimer -= simDt;
        e.yaw = Math.atan2(dx, dz);
        (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.75;
        const pulse = 1 + Math.sin(performance.now() * 0.03) * 0.12;
        e.telegraphRing.scale.setScalar(pulse);
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.25;
          (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0;

          if (e.archetype === 'raider' || e.archetype === 'scientist') {
            this.audio.playShootRifle(true);
            if (dist < 18) {
              this.applyDamageToPlayer(
                e.archetype === 'scientist' ? 14 : 12,
                e.archetype === 'scientist' ? 'Cobalt Scientist LR-300' : 'Scrap Raider Rifle'
              );
            }
          } else {
            e.vx += (dx / Math.max(0.1, dist)) * 11;
            e.vz += (dz / Math.max(0.1, dist)) * 11;
            if (dist < 3.6) {
              this.applyDamageToPlayer(
                e.archetype === 'juggernaut' ? 24 : 15,
                e.archetype === 'juggernaut' ? 'Cobalt Juggernaut' : 'Stalker Wolf'
              );
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= simDt;
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = 0.85;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= simDt;
        if (e.stateTimer <= 0) {
          e.state = 'approach';
        }
      }

      e.x += e.vx * simDt;
      e.z += e.vz * simDt;
      e.vx *= Math.exp(-8 * simDt);
      e.vz *= Math.exp(-8 * simDt);

      const r = Math.hypot(e.x, e.z);
      if (r > PLAYABLE_RADIUS - 4) {
        const s = (PLAYABLE_RADIUS - 4) / r;
        e.x *= s;
        e.z *= s;
      }

      e.y = groundHeightAt(e.x, e.z);
      e.group.position.set(e.x, e.y, e.z);
      e.group.rotation.y = e.yaw;
    }
  }

  private applyDamageToPlayer(amount: number, source: string) {
    if (this.phase !== 'playing' || this.adminGodMode) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtFlash = 0.55;
    this.trauma = Math.min(0.85, this.trauma + 0.38);
    this.audio.playHurt();

    if (this.hp <= 0) {
      this.callbacks.onPlayerDeathTelemetry?.(source, 'You', source, true);
      this.setPhase('gameover');
      this.callbacks.onGameOver({
        outcome: 'defeat',
        timeSurvivedSec: Math.round(this.timeSurvivedSec),
        resourcesGathered: this.resourcesGathered,
        structuresBuilt: this.structuresBuilt,
        hostilesEliminated: this.hostilesEliminated,
        elo: 1340,
        causeOfDeath: source,
      });
    }
  }

  private updateParticles(dt: number) {
    let anyChanged = false;
    for (let i = 0; i < this.particleCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeTranslation(0, -100, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.size * (p.life / p.maxLife);
      _scale.set(s, s, s);
      _quat.identity();
      _vec3A.set(p.x, p.y, p.z);
      _mat4.compose(_vec3A, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = 0;
    }

    this.updateDayNight(dt);
    this.updateParticles(dt);

    if (this.monumentRadar) {
      this.monumentRadar.rotation.y += dt * 0.65;
    }

    this.waterMesh.position.y = -0.65 + Math.sin(now * 0.0012) * 0.06;
    this.mats.waterNormal.offset.set(now * 0.000018, now * 0.000012);

    for (const n of this.resourceNodes) {
      if (n.state.respawnAt !== null && now >= n.state.respawnAt) {
        n.state.respawnAt = null;
        n.state.hp = n.state.maxHp;
        n.group.visible = true;
      }
      if (n.hitFlash > 0) {
        n.hitFlash = Math.max(0, n.hitFlash - dt);
        const squash = n.baseScale * (1 + Math.sin(n.hitFlash * 45) * 0.08);
        n.group.scale.set(squash, n.baseScale * 0.96, squash);
      } else {
        n.group.scale.setScalar(n.baseScale);
      }
    }

    for (const [remoteId, entry] of this.remotePlayerGroups.entries()) {
      _vec3A.set(entry.data.x, entry.data.y, entry.data.z);
      entry.group.position.lerp(_vec3A, 1 - Math.exp(-12 * dt));
      const emoteState = this.remoteEmotes.get(remoteId);
      const rLeftArm = entry.group.getObjectByName('leftArm');
      const rRightArm = entry.group.getObjectByName('rightArm');
      const rLeftLeg = entry.group.getObjectByName('leftLeg');
      const rRightLeg = entry.group.getObjectByName('rightLeg');
      if (emoteState) {
        emoteState.elapsed += dt;
        if (emoteState.elapsed >= emoteState.duration) {
          this.remoteEmotes.delete(remoteId);
          if (rLeftArm) {
            rLeftArm.rotation.set(0, 0, 0);
          }
          if (rRightArm) {
            rRightArm.rotation.set(0, 0, 0);
          }
          if (rLeftLeg) rLeftLeg.rotation.x = 0;
          if (rRightLeg) rRightLeg.rotation.x = 0;
        } else {
          const rPose = computeEmotePose(emoteState.emote, emoteState.elapsed);
          entry.group.position.y += rPose.bodyYOffset;
          entry.group.rotation.y = entry.data.yaw + rPose.bodyYawOffset;
          if (rLeftArm) {
            rLeftArm.rotation.x = rPose.leftArmX;
            rLeftArm.rotation.z = rPose.leftArmZ;
          }
          if (rRightArm) {
            rRightArm.rotation.x = rPose.rightArmX;
            rRightArm.rotation.z = rPose.rightArmZ;
          }
          if (rLeftLeg) rLeftLeg.rotation.x = rPose.leftLegX;
          if (rRightLeg) rRightLeg.rotation.x = rPose.rightLegX;
        }
      } else {
        entry.group.rotation.y = THREE.MathUtils.lerp(entry.group.rotation.y, entry.data.yaw, 1 - Math.exp(-12 * dt));
      }
    }

    if (this.phase === 'title') {
      const t = now * 0.00018;
      const camX = Math.sin(t) * 30;
      const camZ = -12 + Math.cos(t) * 30;
      const groundY = groundHeightAt(camX, camZ);
      this.camera.position.set(camX, Math.max(groundY + 12, 16.5), camZ);
      this.camera.lookAt(0, 6.2, -26);
      this.audio.updateAmbient(dt, {
        biome: 'city',
        isNight: false,
        nearFire: false,
        radLevel: 0,
        radExposure: 0,
        isPlaying: false,
      });
    } else if (this.phase === 'playing') {
      this.timeSurvivedSec += simDt;

      // Facepunch Rust Radiation accumulation near The Dome & Radtown Relay
      const radExposure = radiationAt(this.playerPos.x, this.playerPos.z);
      if (this.adminGodMode) {
        this.hp = this.maxHp;
        this.hunger = 100;
        this.thirst = 100;
        this.rads = 0;
        this.hurtFlash = 0;
      } else {
        this.hunger = Math.max(0, this.hunger - simDt * 0.14);
        this.thirst = Math.max(0, this.thirst - simDt * 0.18);
        if (this.hunger <= 0 || this.thirst <= 0) {
          this.hp = Math.max(0, this.hp - simDt * 1.5);
        }
        if (radExposure > 0) {
          this.rads = Math.min(100, this.rads + radExposure * 0.28 * simDt);
        } else {
          this.rads = Math.max(0, this.rads - 2.4 * simDt);
        }
        if (this.rads > 15) {
          this.hp = Math.max(0, this.hp - simDt * ((this.rads - 15) * 0.045));
        }
      }

      // Passive Furnace Smelting
      if (this.activeFurnaces.length > 0) {
        this.furnaceAccum += simDt;
        if (this.furnaceAccum >= 4.0) {
          this.furnaceAccum = 0;
          this.resources.metal += this.activeFurnaces.length * 2;
          this.resources.scrap += this.activeFurnaces.length;
          this.callbacks.onResourcesChange({ ...this.resources });
        }
      }

      this.pollGamepad(dt);

      if (this.keysHeld.has('ArrowLeft')) this.yaw += 1.9 * dt;
      if (this.keysHeld.has('ArrowRight')) this.yaw -= 1.9 * dt;
      if (this.keysHeld.has('ArrowUp')) this.pitch = Math.min(1.15, this.pitch + 1.4 * dt);
      if (this.keysHeld.has('ArrowDown')) this.pitch = Math.max(-1.25, this.pitch - 1.4 * dt);

      const gpAxes = this.getGamepadMoveAxes();
      const fwdHeld = this.keysHeld.has(this.keyBindings.moveForward);
      const backHeld = this.keysHeld.has(this.keyBindings.moveBackward);
      const leftHeld = this.keysHeld.has(this.keyBindings.moveLeft);
      const rightHeld = this.keysHeld.has(this.keyBindings.moveRight);

      let moveForward = (fwdHeld ? 1 : 0) - (backHeld ? 1 : 0) - gpAxes.y;
      let moveRight = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0) + gpAxes.x;
      const len = Math.hypot(moveForward, moveRight);
      if (len > 1) {
        moveForward /= len;
        moveRight /= len;
      }

      const isSprinting =
        this.keysHeld.has(this.keyBindings.sprint) ||
        this.keysHeld.has('ShiftLeft') ||
        this.keysHeld.has('ShiftRight');
      const speed = this.adminFlyMode ? (isSprinting ? 26.0 : 14.5) : isSprinting ? 10.4 : 6.5;

      const sinY = Math.sin(this.yaw);
      const cosY = Math.cos(this.yaw);
      const wishX = (-sinY * moveForward + cosY * moveRight) * speed;
      const wishZ = (-cosY * moveForward - sinY * moveRight) * speed;

      const accel = this.adminFlyMode ? 16 : this.grounded ? 14 : 5;
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, wishX, accel, simDt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, wishZ, accel, simDt);

      if (this.adminFlyMode) {
        const ascendHeld = this.keysHeld.has(this.keyBindings.jump) || this.keysHeld.has('Space');
        const descendHeld =
          this.keysHeld.has('ControlLeft') ||
          this.keysHeld.has('ControlRight') ||
          this.keysHeld.has('KeyC');
        const vertSpeed = isSprinting ? 19.0 : 11.5;
        const wishY = ((ascendHeld ? 1 : 0) - (descendHeld ? 1 : 0)) * vertSpeed;
        this.playerVel.y = THREE.MathUtils.damp(this.playerVel.y, wishY, 14, simDt);
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
      } else {
        if (this.grounded) this.coyoteTimer = 0.1;
        else this.coyoteTimer = Math.max(0, this.coyoteTimer - simDt);
        if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - simDt);

        if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
          this.playerVel.y = 7.4;
          this.grounded = false;
          this.coyoteTimer = 0;
          this.jumpBufferTimer = 0;
          this.audio.playJump();
        }

        this.playerVel.y -= 20 * simDt;
      }

      this.playerPos.x += this.playerVel.x * simDt;
      this.playerPos.z += this.playerVel.z * simDt;
      this.playerPos.y += this.playerVel.y * simDt;

      const maxRadius = this.adminFlyMode ? WORLD_RADIUS - 4 : PLAYABLE_RADIUS;
      const distFromCenter = Math.hypot(this.playerPos.x, this.playerPos.z);
      if (distFromCenter > maxRadius) {
        const s = maxRadius / distFromCenter;
        this.playerPos.x *= s;
        this.playerPos.z *= s;
      }

      const wasGrounded = this.grounded;
      const floorY = groundHeightAt(this.playerPos.x, this.playerPos.z);
      if (this.playerPos.y <= floorY) {
        if (!wasGrounded && !this.adminFlyMode && this.playerVel.y < -3.5) {
          this.audio.playLand();
          this.landingDip = Math.min(0.26, Math.abs(this.playerVel.y) * 0.02);
        }
        this.playerPos.y = floorY;
        if (this.playerVel.y < 0) this.playerVel.y = 0;
        this.grounded = !this.adminFlyMode;
      } else {
        this.grounded = false;
        if (this.adminFlyMode && this.playerPos.y > floorY + 140) {
          this.playerPos.y = floorY + 140;
          this.playerVel.y = Math.min(0, this.playerVel.y);
        }
      }

      const activeBiome = biomeAt(this.playerPos.x, this.playerPos.z);
      for (const mon of ISLAND_MONUMENTS) {
        if (
          !this.discoveredMonuments.has(mon.id) &&
          Math.hypot(this.playerPos.x - mon.x, this.playerPos.z - mon.z) <= mon.discoverRadius
        ) {
          this.discoveredMonuments.add(mon.id);
        }
      }
      const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
      const stepDist = horizSpeed * simDt;
      if (this.grounded && stepDist > 0.001) {
        this.walkDist += stepDist;
        if (this.walkDist - this.lastFootstepDist > 2.4) {
          this.lastFootstepDist = this.walkDist;
          this.audio.playFootstep(activeBiome);
        }
      }

      const nearCampfire = Math.hypot(this.playerPos.x - (-8.5), this.playerPos.z - 4) < 10;
      const nearFurnace = this.activeFurnaces.some(
        (f) => Math.hypot(this.playerPos.x - f.x, this.playerPos.z - f.z) < 9
      );
      this.audio.updateAmbient(dt, {
        biome: activeBiome,
        isNight: calculateDayNightState(this.worldTimeSec, 240).isNight,
        nearFire: nearCampfire || nearFurnace,
        radLevel: this.rads,
        radExposure,
        isPlaying: true,
      });

      if (this.attackCooldown > 0) {
        this.attackCooldown = Math.max(0, this.attackCooldown - dt);
      }
      if ((this.pointerDown || this.actionKeyHeld) && this.attackCooldown <= 0) {
        this.performPrimaryAction();
      }

      if (this.activeEmote) {
        this.emoteElapsed += dt;
        if (horizSpeed > 2.2 && this.emoteElapsed > 0.25) {
          this.cancelEmote();
        } else if (this.emoteElapsed >= this.emoteDuration) {
          this.cancelEmote();
        }
      }

      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
        this.muzzleFlashLight.intensity = (this.muzzleFlashTimer / 0.055) * 7.5;
      } else {
        this.muzzleFlashLight.intensity = 0;
      }
      if (this.tracerTimer > 0) {
        this.tracerTimer = Math.max(0, this.tracerTimer - dt);
        if (this.tracerTimer <= 0) this.tracerMesh.visible = false;
      }

      // Wrap ambient atmospheric motes smoothly around camera/player (zero allocations)
      const moteAttr = this.ambientMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const windX = activeBiome === 'desert' ? 1.8 : activeBiome === 'snow' ? 0.9 : 0.45;
      const fallY = activeBiome === 'snow' ? -1.4 : -0.32;
      for (let i = 0; i < this.ambientMotePositions.length; i += 3) {
        let mx = this.ambientMotePositions[i] + windX * dt;
        let my = this.ambientMotePositions[i + 1] + fallY * dt;
        let mz = this.ambientMotePositions[i + 2] + 0.35 * dt;
        if (mx - this.playerPos.x > 18) mx -= 36;
        else if (mx - this.playerPos.x < -18) mx += 36;
        if (mz - this.playerPos.z > 18) mz -= 36;
        else if (mz - this.playerPos.z < -18) mz += 36;
        if (my < this.playerPos.y - 1) my += 11;
        else if (my > this.playerPos.y + 10) my -= 11;
        this.ambientMotePositions[i] = mx;
        this.ambientMotePositions[i + 1] = my;
        this.ambientMotePositions[i + 2] = mz;
      }
      moteAttr.needsUpdate = true;

      // Smoothly transition between 1st-person (0) and GTA 3rd-person (1) camera, boom zoom, landing dip & sprint FOV
      const targetBlend = this.cameraMode === 'third' || this.activeEmote !== null ? 1 : 0;
      this.camBlend = THREE.MathUtils.damp(this.camBlend, targetBlend, 12, dt);
      this.smoothThirdPersonDist = THREE.MathUtils.damp(this.smoothThirdPersonDist, this.thirdPersonDist, 14, dt);
      this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 12, dt);
      this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 14, dt);

      const targetFov = computeDynamicFov(this.baseFov, isSprinting && len > 0.1, false);
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 10, dt);
      if (Math.abs(this.currentFov - this.camera.fov) > 0.03) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      this.camSmoothPos.x = THREE.MathUtils.damp(this.camSmoothPos.x, this.playerPos.x, 22, dt);
      this.camSmoothPos.y = THREE.MathUtils.damp(this.camSmoothPos.y, this.playerPos.y, 18, dt);
      this.camSmoothPos.z = THREE.MathUtils.damp(this.camSmoothPos.z, this.playerPos.z, 22, dt);

      this.trauma = Math.max(0, this.trauma - dt * 1.4);
      const shake = this.trauma * this.trauma;
      const shakeX = (Math.random() - 0.5) * shake * 0.08;
      const shakeY = (Math.random() - 0.5) * shake * 0.08;

      const bobY = this.grounded ? Math.sin(this.walkDist * 2.1) * 0.045 : 0;

      // Update Articulated 3rd-Person Avatar Pose & Limb Animation
      this.localAvatar.visible = this.camBlend > 0.15;
      this.localAvatar.position.copy(this.playerPos);
      this.localAvatar.rotation.y = this.yaw;
      const stride = horizSpeed > 0.4 ? Math.sin(this.walkDist * 2.6) * Math.min(0.65, horizSpeed * 0.09) : 0;
      const leftLeg = this.localAvatar.getObjectByName('leftLeg');
      const rightLeg = this.localAvatar.getObjectByName('rightLeg');
      const leftArm = this.localAvatar.getObjectByName('leftArm');
      const rightArm = this.localAvatar.getObjectByName('rightArm');
      this.toolSwingAnim = Math.max(0, this.toolSwingAnim - dt * 5.2);
      const swing = Math.sin(this.toolSwingAnim * Math.PI);
      const activeTool = this.hotbar[this.activeSlotIndex]?.itemId ?? null;
      const aimRaise = activeTool === 'rifle' || activeTool === 'bow' ? 1.15 : 0.25;

      if (this.activeEmote) {
        const pose = computeEmotePose(this.activeEmote, this.emoteElapsed);
        this.localAvatar.position.y = this.playerPos.y + pose.bodyYOffset;
        this.localAvatar.rotation.y = this.yaw + pose.bodyYawOffset;
        if (leftLeg) leftLeg.rotation.x = pose.leftLegX;
        if (rightLeg) rightLeg.rotation.x = pose.rightLegX;
        if (leftArm) {
          leftArm.rotation.x = pose.leftArmX;
          leftArm.rotation.z = pose.leftArmZ;
        }
        if (rightArm) {
          rightArm.rotation.x = pose.rightArmX;
          rightArm.rotation.z = pose.rightArmZ;
        }
        if (this.localHandTool) this.localHandTool.visible = false;
      } else {
        if (leftLeg) leftLeg.rotation.x = stride;
        if (rightLeg) rightLeg.rotation.x = -stride;
        if (leftArm) {
          leftArm.rotation.x = -stride * 0.7;
          leftArm.rotation.z = 0;
        }
        if (rightArm) {
          rightArm.rotation.x = aimRaise + swing * 0.9 - stride * 0.3;
          rightArm.rotation.z = 0;
        }
        if (this.localHandTool) this.localHandTool.visible = true;
      }

      // Compute Smooth Camera Position (1st <-> Over-Right-Shoulder GTA 3rd-Person)
      const effPitch = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.25, 1.18);
      const cosP = Math.cos(effPitch);
      const fwdX = -sinY * cosP;
      const fwdY = Math.sin(effPitch);
      const fwdZ = -cosY * cosP;

      const backDist = this.smoothThirdPersonDist * this.camBlend;
      const shoulderOffset = 0.78 * this.camBlend;
      const eyeY =
        this.camSmoothPos.y + 1.68 - this.landingDip + bobY * (1 - this.camBlend * 0.5) + 0.24 * this.camBlend;

      const camX = this.camSmoothPos.x + cosY * shoulderOffset - fwdX * backDist;
      const camZ = this.camSmoothPos.z - sinY * shoulderOffset - fwdZ * backDist;
      const rawCamY = eyeY - fwdY * backDist;
      const minCamY = groundHeightAt(camX, camZ) + 0.45;
      this.camera.position.set(camX, Math.max(minCamY, rawCamY), camZ);

      _euler.set(effPitch + shakeX, this.yaw + shakeY, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);

      // Viewmodel visibility & swing in 1st-person
      this.viewModelPivot.visible = this.camBlend < 0.45;
      this.viewModelPivot.position.set(
        0.32 - swing * 0.08,
        -0.28 + bobY * 0.3 - swing * 0.08 - this.landingDip * 0.25,
        -0.52 - swing * 0.16
      );
      this.viewModelPivot.rotation.set(-swing * 0.85 + this.recoilPitch * 2.2, swing * 0.3, 0);

      // Network move sync (~10Hz)
      this.netMoveAccum += dt;
      if (this.netMoveAccum >= 0.1) {
        this.netMoveAccum = 0;
        const tool = this.hotbar[this.activeSlotIndex]?.itemId ?? 'rifle';
        this.callbacks.onSendMove(
          Number(this.playerPos.x.toFixed(2)),
          Number(this.playerPos.y.toFixed(2)),
          Number(this.playerPos.z.toFixed(2)),
          Number(this.yaw.toFixed(3)),
          tool,
          Math.round(this.hp)
        );
      }
    }

    this.updateEnemies(simDt);
    this.updateGhostPreview();

    if (this.hitmarkerTimer > 0) this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.6);

    // Throttled HUD updates (~10Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }

    if (!this.isSoftwareGl && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.scheduleNextTick();
  }

  private emitHudSnapshot() {
    const activeTool = this.hotbar[this.activeSlotIndex]?.itemId ?? null;
    const actKey = formatKeyCodeLabel(this.keyBindings.actionFire);
    const camKey = formatKeyCodeLabel(this.keyBindings.toggleCamera);
    let promptText = '';
    if (this.phase === 'playing') {
      const nearbyLoot = this.findNearbyLootable(4.6);
      if (nearbyLoot) {
        promptText =
          nearbyLoot.state.kind === 'loot_crate'
            ? `[${actKey} / LMB] Open Military Supply Crate (+Scrap / Metal / Meds)`
            : `[${actKey} / LMB] Open / Smash Scrap Barrel`;
      } else if (activeTool === 'building_plan') {
        promptText = `[${actKey} / LMB] Place ${BUILD_PIECE_ORDER[this.buildPieceIndex].replace('_', ' ').toUpperCase()} · [${formatKeyCodeLabel(this.keyBindings.cycleBuild)}] Switch`;
      } else if (activeTool === 'hammer') {
        const b = this.findAimedBuilding(7.5 + this.camBlend * 3.5);
        if (b) {
          const nextT = nextBuildingTier(b.piece.tier);
          promptText = nextT
            ? `[${actKey} / LMB] Upgrade ${b.piece.type} (${b.piece.tier} → ${nextT})`
            : `${b.piece.type} (Max Tier: Armored)`;
        }
      } else {
        const node = this.findAimedNode(5.0 + this.camBlend * 3.8);
        if (node) {
          promptText = `[${actKey} / LMB] Harvest ${node.state.kind.replace('_', ' ')} (${Math.round(node.state.hp)} HP)`;
        }
      }
    }

    const compassDeg = (((-THREE.MathUtils.radToDeg(this.yaw)) % 360) + 360) % 360;
    const currentBiome = biomeAt(this.playerPos.x, this.playerPos.z);
    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      hunger: Math.round(this.hunger),
      thirst: Math.round(this.thirst),
      rads: Math.round(this.rads),
      hasSleepingBag: this.respawnAnchor !== null,
      furnaceCount: this.activeFurnaces.length,
      compassDeg: Math.round(compassDeg),
      dayNight: calculateDayNightState(this.worldTimeSec, 240),
      promptText,
      hitmarkerActive: this.hitmarkerTimer > 0,
      hurtFlash: this.hurtFlash,
      gamepadConnected: this.gamepadConnected,
      buildPieceType: BUILD_PIECE_ORDER[this.buildPieceIndex],
      nearbyPlayers: this.remotePlayerGroups.size + 1,
      timeSurvivedSec: Math.round(this.timeSurvivedSec),
      resourcesGathered: this.resourcesGathered,
      structuresBuilt: this.structuresBuilt,
      hostilesEliminated: this.hostilesEliminated,
      cameraMode: this.cameraMode,
      actionKeyLabel: actKey,
      cameraKeyLabel: camKey,
      emoteKeyLabel: formatKeyCodeLabel(this.keyBindings.emoteMenu),
      mapKeyLabel: formatKeyCodeLabel(this.keyBindings.mapOverlay || 'KeyM'),
      activeEmote: this.activeEmote,
      biome: currentBiome,
      biomeLabel: biomeLabel(currentBiome),
      playerX: Number(this.playerPos.x.toFixed(1)),
      playerY: Number(this.playerPos.y.toFixed(1)),
      playerZ: Number(this.playerPos.z.toFixed(1)),
      gridCoord: gridCoordAt(this.playerPos.x, this.playerPos.z),
      discoveredMonuments: Array.from(this.discoveredMonuments),
      combatMode: this.combatMode,
      respawnX: this.respawnAnchor ? Number(this.respawnAnchor.x.toFixed(1)) : null,
      respawnZ: this.respawnAnchor ? Number(this.respawnAnchor.z.toFixed(1)) : null,
      godMode: this.adminGodMode,
      flyMode: this.adminFlyMode,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onBlurBound);
    window.removeEventListener('resize', this.onResizeBound);
    this.renderer.domElement.removeEventListener('mousemove', this.onMouseMoveBound);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDownBound);
    this.renderer.domElement.removeEventListener('wheel', this.onWheelBound);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);

    this.tracerMesh.geometry.dispose();
    (this.tracerMesh.material as THREE.Material).dispose();
    this.ambientMotes.geometry.dispose();
    this.ambientMoteMat.dispose();
    this.composer?.dispose();
    this.mats.dispose();
    this.ghostMat.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
