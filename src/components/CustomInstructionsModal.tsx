import React, { useEffect, useState } from 'react';
import {
  DEFAULT_CUSTOM_INSTRUCTIONS,
  DEFAULT_KEY_BINDINGS,
  KEY_BINDING_LABELS,
  formatKeyCodeLabel,
  getPresetDefaults,
} from '../game/customInstructions';
import type {
  CameraMode,
  CombatRuleset,
  CustomInstructionsConfig,
  GraphicsQualityPreset,
  KeyBindingsConfig,
} from '../game/types';

interface CustomInstructionsModalProps {
  config: CustomInstructionsConfig;
  onSave: (next: CustomInstructionsConfig) => Promise<void>;
  onVolumePreview?: (volumes: {
    masterVolume: number;
    sfxVolume: number;
    ambientVolume: number;
  }) => void;
  onTestSound?: () => void;
  onClose: () => void;
}

export const CustomInstructionsModal: React.FC<CustomInstructionsModalProps> = ({
  config,
  onSave,
  onVolumePreview,
  onTestSound,
  onClose,
}) => {
  const [tab, setTab] = useState<'graphics' | 'controls' | 'admin' | 'instructions'>('graphics');
  const [draft, setDraft] = useState<CustomInstructionsConfig>({
    ...DEFAULT_CUSTOM_INSTRUCTIONS,
    ...config,
    keyBindings: { ...DEFAULT_KEY_BINDINGS, ...(config.keyBindings || {}) },
  });
  const [rebindingKey, setRebindingKey] = useState<keyof KeyBindingsConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Admin PIN Change State
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState('');
  const [pinError, setPinError] = useState('');
  const [changingPin, setChangingPin] = useState(false);

  useEffect(() => {
    if (!rebindingKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebindingKey(null);
        return;
      }
      setDraft((prev) => ({
        ...prev,
        keyBindings: {
          ...prev.keyBindings,
          [rebindingKey]: e.code,
        },
      }));
      setStatusMsg(`Bound "${rebindingKey}" to ${formatKeyCodeLabel(e.code)}. Click Save & Apply Live.`);
      setRebindingKey(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [rebindingKey]);

  const handlePresetSelect = (preset: GraphicsQualityPreset) => {
    setDraft((prev) => ({
      ...prev,
      ...getPresetDefaults(preset),
    }));
  };

  const handleCameraSelect = (cameraMode: CameraMode) => {
    setDraft((prev) => ({
      ...prev,
      cameraMode,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      await onSave(draft);
      setStatusMsg('Saved & applied to 3D renderer, controls, and Gemini context.');
    } catch {
      setStatusMsg('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetKeys = () => {
    setDraft((prev) => ({
      ...prev,
      keyBindings: { ...DEFAULT_KEY_BINDINGS },
    }));
    setStatusMsg('Restored default key bindings (E Fire/Open Crates, F 1st/3rd Camera).');
  };

  const handleResetAll = async () => {
    const resetCfg: CustomInstructionsConfig = {
      ...DEFAULT_CUSTOM_INSTRUCTIONS,
      keyBindings: { ...DEFAULT_KEY_BINDINGS },
      updatedAt: new Date().toISOString(),
    };
    setDraft(resetCfg);
    setSaving(true);
    try {
      await onSave(resetCfg);
      setStatusMsg('Restored default 4K / GTA settings and key bindings.');
    } finally {
      setSaving(false);
    }
  };

  const handlePinChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinMsg('');
    setPinError('');
    if (!currentPin.trim() || !newPin.trim()) {
      setPinError('Enter your current Admin PIN and a new PIN.');
      return;
    }
    if (newPin.trim().length < 4) {
      setPinError('New Admin PIN must be at least 4 characters.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('New PIN and confirmation do not match.');
      return;
    }
    setChangingPin(true);
    try {
      const res = await fetch('/api/admin/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPin: currentPin.trim(),
          newPin: newPin.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data.error || 'Could not update Admin PIN.');
      } else {
        setPinMsg('Admin Panel PIN updated and encrypted on server.');
        setCurrentPin('');
        setNewPin('');
        setConfirmPin('');
      }
    } catch {
      setPinError('Network error while updating Admin PIN.');
    } finally {
      setChangingPin(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div
        role="dialog"
        aria-label="Settings, Button Mapping, 4K Graphics and Admin PIN"
        className="w-full max-w-4xl bg-[#111315] border border-[#ebe6dd]/20 shadow-2xl flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#ebe6dd]/15 bg-[#0c0e10]">
          <div>
            <h2 className="text-base font-black uppercase tracking-widest text-[#ebe6dd]">
              Settings, Button Mapping &amp; 4K Studio
            </h2>
            <p className="text-xs text-[#989389]">
              Configure 4K visuals, 1st/3rd person camera, key bindings, Admin Panel PIN, and saved instructions
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 bg-[#24292e] hover:bg-[#31383f] text-xs font-bold uppercase tracking-wider text-[#ebe6dd] border border-[#ebe6dd]/20 cursor-pointer"
          >
            Close
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-[#ebe6dd]/10 bg-[#14171a]">
          {[
            { id: 'graphics', label: '4K Graphics & Sound' },
            { id: 'controls', label: 'Button Mapping' },
            { id: 'admin', label: 'Admin Panel PIN' },
            { id: 'instructions', label: 'Custom Instructions' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                tab === t.id
                  ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                  : 'bg-[#1b1f24] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'admin' ? (
          <form onSubmit={handlePinChange} className="p-5 overflow-y-auto oxide-scroll space-y-4 flex-1">
            <div className="p-4 bg-[#16191d] border border-[#ebe6dd]/15 space-y-4 max-w-lg">
              <div>
                <h3 className="text-xs font-black uppercase tracking-widest text-[#d98a2b]">
                  Admin Panel Security PIN
                </h3>
                <p className="text-xs text-[#989389] mt-1">
                  Protects the Admin Operations, RBAC, and Analytics Console.
                </p>
              </div>

              {pinError && (
                <div className="p-2.5 bg-[#2e1816] border border-[#cd412b] text-xs text-[#ffb0a3]">
                  {pinError}
                </div>
              )}
              {pinMsg && (
                <div className="p-2.5 bg-[#1a2920] border border-[#6b8e4e] text-xs text-[#c5e8a8]">
                  {pinMsg}
                </div>
              )}

              <div className="space-y-3 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase text-[#989389]">
                    Current Admin PIN
                  </span>
                  <input
                    type="password"
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value)}
                    placeholder="Enter current Admin PIN"
                    className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase text-[#989389]">
                    New Admin PIN
                  </span>
                  <input
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="Minimum 4 digits or characters"
                    className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] tabular-nums"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-bold uppercase text-[#989389]">
                    Confirm New Admin PIN
                  </span>
                  <input
                    type="password"
                    value={confirmPin}
                    onChange={(e) => setConfirmPin(e.target.value)}
                    placeholder="Re-enter new PIN"
                    className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] tabular-nums"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={changingPin}
                className="px-5 py-2 bg-[#cd412b] hover:bg-[#e04b33] disabled:opacity-50 text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
              >
                {changingPin ? 'Updating PIN...' : 'Update Admin PIN'}
              </button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="p-5 overflow-y-auto oxide-scroll space-y-5 flex-1"
          >
            {tab === 'graphics' && (
              <div className="p-4 bg-[#16191d] border border-[#ebe6dd]/15 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-black uppercase tracking-widest text-[#4ad4ff]">
                    4K Visuals, Highest Graphics &amp; Camera Perspective
                  </h3>
                  <span className="text-[11px] text-[#989389] tabular-nums">
                    Active: {draft.graphicsPreset.replace('_', ' ').toUpperCase()} · {draft.targetFps} FPS
                  </span>
                </div>

                {/* Rust Combat Ruleset (PvP / PvE) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      id: 'pvp' as CombatRuleset,
                      title: 'PvP · Official Rust Ruleset',
                      desc: 'Full player-vs-player combat, raiding, and Scientist guards at monuments.',
                    },
                    {
                      id: 'pve' as CombatRuleset,
                      title: 'PvE · Co-Op & Base Building',
                      desc: 'Safe co-op exploration with fewer NPCs, lower aggro, and zero base raiding.',
                    },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          combatMode: mode.id,
                        }))
                      }
                      className={`p-3 text-left border transition-colors cursor-pointer ${
                        draft.combatMode === mode.id
                          ? mode.id === 'pve'
                            ? 'bg-[#6b8e4e]/25 border-[#86ae65] text-[#ebe6dd]'
                            : 'bg-[#cd412b]/25 border-[#e6543c] text-[#ebe6dd]'
                          : 'bg-[#111315] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                      }`}
                    >
                      <div className="text-xs font-black uppercase tracking-wider text-[#ebe6dd]">
                        {mode.title}
                      </div>
                      <div className="text-[11px] mt-1 leading-snug">{mode.desc}</div>
                    </button>
                  ))}
                </div>

                {/* Camera Mode Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      id: 'third' as const,
                      title: '3rd Person GTA Camera',
                      desc: 'Over-shoulder tactical view with full articulated character & weapon.',
                    },
                    {
                      id: 'first' as const,
                      title: '1st Person FPS Camera',
                      desc: 'Direct eye-level iron-sight viewmodel for precision aim.',
                    },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleCameraSelect(c.id)}
                      className={`p-3 text-left border transition-colors cursor-pointer ${
                        draft.cameraMode === c.id
                          ? 'bg-[#21526e]/40 border-[#4ad4ff] text-[#ebe6dd]'
                          : 'bg-[#111315] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                      }`}
                    >
                      <div className="text-xs font-black uppercase tracking-wider text-[#ebe6dd]">
                        {c.title}
                      </div>
                      <div className="text-[11px] mt-1 leading-snug">{c.desc}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      id: 'ultra_4k' as const,
                      title: '4K Ultra Visuals',
                      desc: '4096px soft shadows, 1.5x HiDPI supersampling, ACES HDR.',
                    },
                    {
                      id: 'balanced_hd' as const,
                      title: 'Balanced 1440p',
                      desc: '2048px shadows, 1.25x render scale, 120 FPS responsive.',
                    },
                    {
                      id: 'competitive_fps' as const,
                      title: 'Competitive 144+ FPS',
                      desc: 'Max frame rate, 90° wide FOV, lightweight shadow pass.',
                    },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handlePresetSelect(p.id)}
                      className={`p-3 text-left border transition-colors cursor-pointer ${
                        draft.graphicsPreset === p.id
                          ? 'bg-[#cd412b]/25 border-[#e6543c] text-[#ebe6dd]'
                          : 'bg-[#111315] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                      }`}
                    >
                      <div className="text-xs font-black uppercase tracking-wider text-[#ebe6dd]">
                        {p.title}
                      </div>
                      <div className="text-[11px] mt-1 leading-snug">{p.desc}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      4K Render Scale ({draft.resolutionScale.toFixed(2)}x)
                    </span>
                    <input
                      type="range"
                      min={0.75}
                      max={2.0}
                      step={0.25}
                      value={draft.resolutionScale}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, resolutionScale: Number(e.target.value) }))
                      }
                      className="accent-[#cd412b]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      Shadow Resolution
                    </span>
                    <select
                      value={draft.shadowQuality}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          shadowQuality: e.target.value as CustomInstructionsConfig['shadowQuality'],
                        }))
                      }
                      className="px-2.5 py-1.5 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd]"
                    >
                      <option value="4k">4K Soft (4096px)</option>
                      <option value="2k">2K Soft (2048px)</option>
                      <option value="off">Off (Max FPS)</option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      Camera FOV ({draft.fov}°)
                    </span>
                    <input
                      type="range"
                      min={68}
                      max={105}
                      step={1}
                      value={draft.fov}
                      onChange={(e) => setDraft((p) => ({ ...p, fov: Number(e.target.value) }))}
                      className="accent-[#4ad4ff]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      Target Frame Rate
                    </span>
                    <select
                      value={draft.targetFps}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          targetFps: Number(e.target.value) as 60 | 120 | 144,
                        }))
                      }
                      className="px-2.5 py-1.5 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd]"
                    >
                      <option value={144}>144 FPS</option>
                      <option value={120}>120 FPS</option>
                      <option value={60}>60 FPS</option>
                    </select>
                  </label>
                </div>

                {/* In-Game Sound & Audio Mixer */}
                <div className="pt-3 border-t border-[#ebe6dd]/10 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-black uppercase tracking-widest text-[#d98a2b]">
                        In-Game Sound &amp; Audio Mixer
                      </h4>
                      <p className="text-[11px] text-[#989389]">
                        Weapon ballistics, biome footsteps, Geiger ticks, campfire hearth &amp; wind
                      </p>
                    </div>
                    {onTestSound && (
                      <button
                        type="button"
                        onClick={onTestSound}
                        className="px-3 py-1.5 bg-[#1b1f24] hover:bg-[#252b32] text-[11px] font-bold uppercase tracking-wider text-[#4ad4ff] border border-[#4ad4ff]/40 cursor-pointer"
                      >
                        Test Audio
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase text-[#989389] tabular-nums">
                        Master Volume ({Math.round(draft.masterVolume * 100)}%)
                      </span>
                      <input
                        type="range"
                        aria-label="Master Volume"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(draft.masterVolume * 100)}
                        onChange={(e) => {
                          const masterVolume = Number(e.target.value) / 100;
                          setDraft((p) => {
                            const next = { ...p, masterVolume };
                            onVolumePreview?.({
                              masterVolume: next.masterVolume,
                              sfxVolume: next.sfxVolume,
                              ambientVolume: next.ambientVolume,
                            });
                            return next;
                          });
                        }}
                        className="accent-[#cd412b]"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase text-[#989389] tabular-nums">
                        Combat &amp; SFX ({Math.round(draft.sfxVolume * 100)}%)
                      </span>
                      <input
                        type="range"
                        aria-label="Combat and SFX Volume"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(draft.sfxVolume * 100)}
                        onChange={(e) => {
                          const sfxVolume = Number(e.target.value) / 100;
                          setDraft((p) => {
                            const next = { ...p, sfxVolume };
                            onVolumePreview?.({
                              masterVolume: next.masterVolume,
                              sfxVolume: next.sfxVolume,
                              ambientVolume: next.ambientVolume,
                            });
                            return next;
                          });
                        }}
                        className="accent-[#d98a2b]"
                      />
                    </label>

                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase text-[#989389] tabular-nums">
                        Biome Wind &amp; Ambient ({Math.round(draft.ambientVolume * 100)}%)
                      </span>
                      <input
                        type="range"
                        aria-label="Biome Wind and Ambient Volume"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(draft.ambientVolume * 100)}
                        onChange={(e) => {
                          const ambientVolume = Number(e.target.value) / 100;
                          setDraft((p) => {
                            const next = { ...p, ambientVolume };
                            onVolumePreview?.({
                              masterVolume: next.masterVolume,
                              sfxVolume: next.sfxVolume,
                              ambientVolume: next.ambientVolume,
                            });
                            return next;
                          });
                        }}
                        className="accent-[#4ad4ff]"
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {tab === 'controls' && (
              <div className="p-4 bg-[#16191d] border border-[#ebe6dd]/15 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-black uppercase tracking-widest text-[#d98a2b]">
                      Interactive Button Mapping
                    </h3>
                    <p className="text-[11px] text-[#989389]">
                      Click any binding button, then press any key to assign. Press Esc to cancel.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetKeys}
                    className="px-3 py-1.5 bg-[#1b1f24] hover:bg-[#252b32] text-[11px] font-bold uppercase border border-[#ebe6dd]/15 text-[#ebe6dd] cursor-pointer"
                  >
                    Reset Key Defaults
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {KEY_BINDING_LABELS.map((item) => {
                    const isListening = rebindingKey === item.key;
                    const code = draft.keyBindings[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-2 p-2.5 bg-[#111315] border border-[#ebe6dd]/15"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#ebe6dd]">{item.label}</div>
                          <div className="text-[11px] text-[#989389]">{item.hint}</div>
                        </div>
                        <button
                          type="button"
                          data-rebind={item.key}
                          onClick={() => setRebindingKey(item.key)}
                          className={`min-w-[84px] px-3 py-1.5 text-xs font-black uppercase tracking-wider border cursor-pointer ${
                            isListening
                              ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                              : 'bg-[#1c2127] hover:bg-[#282f37] border-[#ebe6dd]/25 text-[#4ad4ff]'
                          }`}
                        >
                          {isListening ? 'Press Key...' : formatKeyCodeLabel(code)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'instructions' && (
              <div className="p-4 bg-[#16191d] border border-[#ebe6dd]/15 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-widest text-[#d98a2b]">
                  Saved Gemini Custom Instructions (Style, Framework &amp; Preferences)
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      App Style &amp; Aesthetic
                    </span>
                    <textarea
                      rows={2}
                      value={draft.appStyle}
                      onChange={(e) => setDraft((p) => ({ ...p, appStyle: e.target.value }))}
                      className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] focus:outline-none focus:border-[#cd412b]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      Preferred Frameworks &amp; Architecture
                    </span>
                    <textarea
                      rows={2}
                      value={draft.preferredFramework}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, preferredFramework: e.target.value }))
                      }
                      className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] focus:outline-none focus:border-[#cd412b]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      4K Visual &amp; FPS Directives
                    </span>
                    <textarea
                      rows={2}
                      value={draft.visualTarget}
                      onChange={(e) => setDraft((p) => ({ ...p, visualTarget: e.target.value }))}
                      className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] focus:outline-none focus:border-[#cd412b]"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase text-[#989389]">
                      Additional Build &amp; Assistant Preferences
                    </span>
                    <textarea
                      rows={2}
                      value={draft.extraPreferences}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, extraPreferences: e.target.value }))
                      }
                      className="px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-[#ebe6dd] focus:outline-none focus:border-[#cd412b]"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-[#6b8e4e] font-semibold">
                {statusMsg || 'Settings persist in encrypted storage and apply immediately.'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleResetAll}
                  className="px-4 py-2 bg-[#1b1f24] hover:bg-[#252b32] text-xs font-bold uppercase tracking-wider text-[#989389] border border-[#ebe6dd]/15 cursor-pointer"
                >
                  Reset All Defaults
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#cd412b] hover:bg-[#e04b33] disabled:opacity-50 text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save & Apply Live'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
