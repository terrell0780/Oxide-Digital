import type {
  CustomInstructionsConfig,
  GraphicsQualityPreset,
  KeyBindingsConfig,
} from './types';

export const DEFAULT_KEY_BINDINGS: KeyBindingsConfig = {
  actionFire: 'KeyE',
  toggleCamera: 'KeyF',
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space',
  cycleBuild: 'KeyQ',
  buildMode: 'KeyB',
  craftingMenu: 'Tab',
  voiceChat: 'KeyV',
  emoteMenu: 'KeyX',
  mapOverlay: 'KeyM',
};

export const KEY_BINDING_LABELS: Array<{ key: keyof KeyBindingsConfig; label: string; hint: string }> = [
  { key: 'actionFire', label: 'Action / Fire / Open Crates', hint: 'Fires weapon, swings tool, or opens nearby crates' },
  { key: 'toggleCamera', label: '1st / 3rd Person Camera', hint: 'Switches between 1st-person and GTA 3rd-person view' },
  { key: 'moveForward', label: 'Move Forward', hint: 'Walk or sprint forward' },
  { key: 'moveBackward', label: 'Move Backward', hint: 'Backpedal' },
  { key: 'moveLeft', label: 'Strafe Left', hint: 'Move left' },
  { key: 'moveRight', label: 'Strafe Right', hint: 'Move right' },
  { key: 'sprint', label: 'Sprint', hint: 'Hold to run faster' },
  { key: 'jump', label: 'Jump', hint: 'Leap over obstacles' },
  { key: 'buildMode', label: 'Building Plan Mode', hint: 'Equip or stow building blueprint' },
  { key: 'cycleBuild', label: 'Cycle Build Piece', hint: 'Switch foundation, wall, doorway, roof' },
  { key: 'craftingMenu', label: 'Crafting Workbench', hint: 'Open / close field crafting' },
  { key: 'voiceChat', label: 'Push-To-Talk Voice', hint: 'Toggle proximity squad mic' },
  { key: 'emoteMenu', label: 'Emote Radial Wheel', hint: 'Hold to choose Wave, Dance, or Surrender' },
  { key: 'mapOverlay', label: 'Tactical Island Map', hint: 'Toggle live map overlay without pausing' },
];

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'SHIFT';
  if (code === 'Space') return 'SPACE';
  if (code === 'Tab') return 'TAB';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'CTRL';
  return code.toUpperCase();
}

export const DEFAULT_CUSTOM_INSTRUCTIONS: CustomInstructionsConfig = {
  appStyle:
    'Realistic Grand Theft Auto Coastal Survival — urban asphalt highways, clearcoat vehicles, concrete/glass architecture, charcoal steel HUD.',
  preferredFramework:
    'React 19 + TypeScript + Tailwind CSS + Three.js WebGL2 / Unreal Engine 5 Iris Dedicated Architecture.',
  visualTarget:
    '4K UHD sharp procedural PBR textures, ACES Filmic tone mapping, max anisotropic filtering, and smooth 120+ FPS frame pacing.',
  extraPreferences:
    'Always prioritize responsive keyboard/mouse/gamepad controls, E button action for firing and opening crates, 1st/3rd person camera, and persistent encrypted server state.',
  graphicsPreset: 'ultra_4k',
  resolutionScale: 1.5,
  shadowQuality: '4k',
  fov: 78,
  targetFps: 120,
  cameraMode: 'third',
  combatMode: 'pvp',
  masterVolume: 0.85,
  sfxVolume: 0.9,
  ambientVolume: 0.65,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  updatedAt: new Date(0).toISOString(),
};

export interface ComputedRenderParams {
  pixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: 512 | 2048 | 4096;
  toneMappingExposure: number;
  fov: number;
}

export function computeRenderSettings(
  cfg: Pick<CustomInstructionsConfig, 'graphicsPreset' | 'resolutionScale' | 'shadowQuality' | 'fov'>,
  devicePixelRatio: number,
  isSoftwareGl: boolean
): ComputedRenderParams {
  const safeFov = Math.max(65, Math.min(108, Math.round(cfg.fov || 78)));
  if (isSoftwareGl) {
    return {
      pixelRatio: 1,
      shadowsEnabled: false,
      shadowMapSize: 512,
      toneMappingExposure: 1.08,
      fov: safeFov,
    };
  }

  const baseDpr = Math.max(1, Math.min(2.5, devicePixelRatio || 1));
  const scale = Math.max(0.75, Math.min(2.0, cfg.resolutionScale || 1.25));

  let presetCap = 2.0;
  let exposure = 1.08;
  if (cfg.graphicsPreset === 'competitive_fps') {
    presetCap = 1.35;
    exposure = 1.05;
  } else if (cfg.graphicsPreset === 'ultra_4k') {
    presetCap = 2.5;
    exposure = 1.12;
  }

  const pixelRatio = Math.max(0.75, Math.min(presetCap, baseDpr * scale));
  const shadowsEnabled = cfg.graphicsPreset !== 'competitive_fps' && cfg.shadowQuality !== 'off';
  const shadowMapSize: 512 | 2048 | 4096 =
    cfg.shadowQuality === '4k' && cfg.graphicsPreset === 'ultra_4k' ? 4096 : 2048;

  return {
    pixelRatio: Number(pixelRatio.toFixed(2)),
    shadowsEnabled,
    shadowMapSize,
    toneMappingExposure: exposure,
    fov: safeFov,
  };
}

export function getPresetDefaults(preset: GraphicsQualityPreset): Partial<CustomInstructionsConfig> {
  if (preset === 'competitive_fps') {
    return {
      graphicsPreset: 'competitive_fps',
      resolutionScale: 1.0,
      shadowQuality: 'off',
      targetFps: 144,
      fov: 90,
    };
  }
  if (preset === 'balanced_hd') {
    return {
      graphicsPreset: 'balanced_hd',
      resolutionScale: 1.25,
      shadowQuality: '2k',
      targetFps: 120,
      fov: 80,
    };
  }
  return {
    graphicsPreset: 'ultra_4k',
    resolutionScale: 1.5,
    shadowQuality: '4k',
    targetFps: 120,
    fov: 78,
  };
}

export function computeAudioGains(
  cfg: Partial<Pick<CustomInstructionsConfig, 'masterVolume' | 'sfxVolume' | 'ambientVolume'>>,
  muted: boolean
): { masterGain: number; sfxGain: number; ambientGain: number } {
  const clamp01 = (v: number | undefined, fallback: number) =>
    Math.max(0, Math.min(1, typeof v === 'number' && Number.isFinite(v) ? v : fallback));
  if (muted) {
    return { masterGain: 0, sfxGain: 0, ambientGain: 0 };
  }
  const masterGain = clamp01(cfg.masterVolume, DEFAULT_CUSTOM_INSTRUCTIONS.masterVolume);
  const sfxGain = clamp01(cfg.sfxVolume, DEFAULT_CUSTOM_INSTRUCTIONS.sfxVolume);
  const ambientGain = clamp01(cfg.ambientVolume, DEFAULT_CUSTOM_INSTRUCTIONS.ambientVolume);
  return {
    masterGain: Number(masterGain.toFixed(3)),
    sfxGain: Number(sfxGain.toFixed(3)),
    ambientGain: Number(ambientGain.toFixed(3)),
  };
}

export function buildInstructionsPromptBlock(cfg?: CustomInstructionsConfig | null): string {
  if (!cfg) return '';
  return (
    `\n\n[USER SAVED CUSTOM INSTRUCTIONS — ALWAYS HONOR THESE PREFERENCES]\n` +
    `- App Style: ${cfg.appStyle}\n` +
    `- Preferred Frameworks: ${cfg.preferredFramework}\n` +
    `- Visual & FPS Target: ${cfg.visualTarget} (Preset: ${cfg.graphicsPreset}, Target FPS: ${cfg.targetFps}, Scale: ${cfg.resolutionScale}x)\n` +
    `- Camera Mode: ${cfg.cameraMode} person\n` +
    `- Additional Preferences: ${cfg.extraPreferences}`
  );
}
