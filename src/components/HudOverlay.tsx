import React, { useEffect, useRef, useState } from 'react';
import type { HudSnapshot } from '../engine/SurvivalWorld';
import type {
  BiomeId,
  ChatMessage,
  HotbarSlot,
  KillFeedEntry,
  ResourceBag,
  ToolId,
} from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  resources: ResourceBag;
  hotbar: HotbarSlot[];
  activeSlot: number;
  serverName: string;
  muted: boolean;
  voiceActive: boolean;
  chatMessages: ChatMessage[];
  chatOpen: boolean;
  mapOpen?: boolean;
  emoteWheelOpen?: boolean;
  killFeed: KillFeedEntry[];
  onToggleChat: (open?: boolean) => void;
  onSendChat: (text: string) => void;
  onToggleMap?: () => void;
  onSelectSlot: (idx: number) => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onToggleCamera: () => void;
  onOpenCraft: () => void;
  onOpenLobby: () => void;
  onOpenOps: () => void;
  onOpenAi: () => void;
  onOpenCasino: () => void;
  onOpenInstructions: () => void;
  onPause: () => void;
}

function ToolIcon({ itemId }: { itemId: ToolId | null }) {
  if (!itemId) return null;
  switch (itemId) {
    case 'rock':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <polygon points="6,16 4,10 10,5 18,7 20,14 14,19" fill="#8b9094" stroke="#111315" strokeWidth="1.6" />
          <polyline points="8,9 13,11 16,8" fill="none" stroke="#cfd4d8" strokeWidth="1.2" />
        </svg>
      );
    case 'hatchet':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <line x1="6" y1="20" x2="17" y2="5" stroke="#8a623f" strokeWidth="3" strokeLinecap="round" />
          <polygon points="12,5 20,4 19,12 13,10" fill="#a8aeb3" stroke="#111315" strokeWidth="1.4" />
        </svg>
      );
    case 'pickaxe':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <line x1="6" y1="20" x2="17" y2="7" stroke="#8a623f" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M9,4 Q16,5 20,12 L17,13 Q14,8 9,7 Z" fill="#a8aeb3" stroke="#111315" strokeWidth="1.3" />
        </svg>
      );
    case 'building_plan':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <rect x="4" y="5" width="16" height="14" rx="1.5" fill="#2c5d8f" stroke="#ebe6dd" strokeWidth="1.4" />
          <path d="M7,15 L12,9 L17,15 M9,15 L9,12 M15,15 L15,12" fill="none" stroke="#d9f0ff" strokeWidth="1.4" />
        </svg>
      );
    case 'hammer':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <line x1="6" y1="19" x2="15" y2="8" stroke="#8a623f" strokeWidth="3" strokeLinecap="round" />
          <rect x="11" y="4" width="9" height="5" rx="1" transform="rotate(35 15 6)" fill="#7d858d" stroke="#111315" strokeWidth="1.3" />
        </svg>
      );
    case 'bow':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <path d="M6,19 Q17,12 6,5" fill="none" stroke="#a67449" strokeWidth="2.4" />
          <line x1="6" y1="5" x2="6" y2="19" stroke="#ebe6dd" strokeWidth="1" />
          <line x1="5" y1="12" x2="19" y2="12" stroke="#d98a2b" strokeWidth="1.8" />
        </svg>
      );
    case 'rifle':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <rect x="3" y="10" width="15" height="4" fill="#464d54" stroke="#111315" strokeWidth="1.2" />
          <rect x="18" y="11" width="4" height="2" fill="#828a91" />
          <polygon points="3,10 6,10 5,16 2,16" fill="#8a623f" />
          <rect x="10" y="14" width="2.5" height="5" fill="#26292c" />
        </svg>
      );
    case 'bandage':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <rect x="4" y="6" width="16" height="12" rx="2" fill="#e6dfd3" stroke="#111315" strokeWidth="1.4" />
          <path d="M12,9 V15 M9,12 H15" stroke="#cd412b" strokeWidth="2.4" />
        </svg>
      );
    case 'campfire':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <path d="M12,4 C15,9 17,12 15,16 C14,18 10,18 9,16 C7,12 9,9 12,4 Z" fill="#ff6a1a" />
          <line x1="5" y1="19" x2="19" y2="16" stroke="#7a5536" strokeWidth="2.5" />
          <line x1="5" y1="16" x2="19" y2="19" stroke="#5b3d25" strokeWidth="2.5" />
        </svg>
      );
    case 'torch':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <line x1="7" y1="20" x2="14" y2="10" stroke="#8a623f" strokeWidth="3" strokeLinecap="round" />
          <path d="M15,4 C18,7 18,10 15,12 C13,11 12,8 15,4 Z" fill="#ff8822" />
        </svg>
      );
    case 'syringe':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <line x1="5" y1="19" x2="9" y2="15" stroke="#cd412b" strokeWidth="2.4" />
          <rect x="9" y="8" width="6" height="9" rx="1" transform="rotate(45 12 12)" fill="#7ef29d" stroke="#111315" strokeWidth="1.2" />
          <line x1="16" y1="8" x2="20" y2="4" stroke="#cfd4d8" strokeWidth="1.8" />
        </svg>
      );
    case 'sleeping_bag':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <rect x="4" y="7" width="16" height="10" rx="2" fill="#4c6440" stroke="#111315" strokeWidth="1.4" />
          <rect x="5" y="9" width="4" height="6" rx="1" fill="#cfc7b4" />
        </svg>
      );
    case 'furnace':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6">
          <path d="M6,20 L7,10 L10,5 L14,5 L17,10 L18,20 Z" fill="#82878c" stroke="#111315" strokeWidth="1.4" />
          <rect x="10" y="14" width="4" height="5" fill="#ff6a1a" />
        </svg>
      );
  }
}

function getCardinalLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function getBiomeBadgeClass(biome: BiomeId): string {
  switch (biome) {
    case 'desert':
      return 'text-[#f0b35e] border-[#f0b35e]/35';
    case 'snow':
      return 'text-[#7ce0ff] border-[#7ce0ff]/35';
    case 'forest':
      return 'text-[#87b862] border-[#87b862]/35';
    default:
      return 'text-[#ebe6dd] border-[#ebe6dd]/25';
  }
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  resources,
  hotbar,
  activeSlot,
  serverName,
  muted,
  voiceActive,
  chatMessages,
  chatOpen,
  mapOpen = false,
  emoteWheelOpen = false,
  killFeed,
  onToggleChat,
  onSendChat,
  onToggleMap,
  onSelectSlot,
  onToggleMute,
  onToggleVoice,
  onToggleCamera,
  onOpenCraft,
  onOpenLobby,
  onOpenOps,
  onOpenAi,
  onOpenCasino,
  onOpenInstructions,
  onPause,
}) => {
  const activeTool = hotbar[activeSlot]?.itemId;
  const [draft, setDraft] = useState('');
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (chatOpen) {
      const id = window.requestAnimationFrame(() => {
        chatInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [chatOpen]);

  const handleChatKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      const trimmed = draft.trim();
      if (trimmed) {
        onSendChat(trimmed);
      }
      setDraft('');
      chatInputRef.current?.blur();
      onToggleChat(false);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDraft('');
      chatInputRef.current?.blur();
      onToggleChat(false);
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Peripheral hurt vignette */}
      {hud.hurtFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(205, 45, 32, ${Math.min(0.75, hud.hurtFlash)})`,
          }}
        />
      )}

      {/* Top-Left: Compass, Time-of-Day, Shard & Anti-Cheat */}
      <div className="fixed top-3 left-3 flex flex-col gap-1.5">
        <div className="flex items-center gap-3 px-3 py-1.5 bg-[#14171a]/88 border border-[#ebe6dd]/15 text-xs">
          <span className="font-black text-[#d98a2b] tabular-nums tracking-wider">
            {getCardinalLabel(hud.compassDeg)} {hud.compassDeg}°
          </span>
          <span className="text-[#ebe6dd]/25">|</span>
          <span className="font-bold tabular-nums text-[#ebe6dd]">
            {hud.dayNight.clockLabel} {hud.dayNight.phaseLabel}
          </span>
          <span className="text-[#ebe6dd]/25">|</span>
          <span className="text-[#6b8e4e] font-semibold uppercase tracking-wider text-[11px]">
            EAC SHIELD ON
          </span>
          {hud.godMode && (
            <>
              <span className="text-[#ebe6dd]/25">|</span>
              <span
                data-testid="hud-god-badge"
                className="text-[#f0b35e] font-black uppercase tracking-wider text-[11px]"
              >
                GOD MODE
              </span>
            </>
          )}
          {hud.flyMode && (
            <>
              <span className="text-[#ebe6dd]/25">|</span>
              <span
                data-testid="hud-fly-badge"
                className="text-[#4ad4ff] font-black uppercase tracking-wider text-[11px]"
              >
                FLY [SPACE ↑ / CTRL ↓]
              </span>
            </>
          )}
          {voiceActive && (
            <>
              <span className="text-[#ebe6dd]/25">|</span>
              <span className="text-[#4ad4ff] font-bold uppercase tracking-wider text-[11px]">
                MIC TX
              </span>
            </>
          )}
        </div>
        <div className="px-2.5 py-1 bg-[#14171a]/78 border border-[#ebe6dd]/10 text-[11px] text-[#989389] flex items-center gap-2">
          <span
            data-testid="biome-badge"
            className={`px-1.5 py-0.5 border text-[10px] font-black uppercase tracking-wider bg-[#0c0e10]/70 ${getBiomeBadgeClass(
              hud.biome
            )}`}
          >
            {hud.biomeLabel}
          </span>
          <span className="truncate max-w-[190px]">{serverName}</span>
          <span className="text-[#ebe6dd]/30">·</span>
          <span className="tabular-nums text-[#ebe6dd]/85">{hud.nearbyPlayers} Online</span>
          {hud.gamepadConnected && (
            <>
              <span className="text-[#ebe6dd]/30">·</span>
              <span className="text-[#d98a2b] font-semibold">PAD READY</span>
            </>
          )}
        </div>
      </div>

      {/* Top-Right: Compact Square Utility Buttons */}
      <div className="fixed top-3 right-3 flex items-center gap-1.5 pointer-events-auto">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenCraft();
          }}
          title="Crafting [Tab]"
          aria-label="Open Crafting Menu"
          className="h-9 px-2.5 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/20 text-[11px] font-bold uppercase tracking-wider text-[#ebe6dd] cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>Craft</span>
          <span className="hidden sm:inline text-[#989389]">Tab</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenCasino();
          }}
          title="In-Game Store, 2D Arcade & Rust Casino [G]"
          aria-label="Open In-Game Store and Rust Casino"
          className="h-9 px-2.5 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#d98a2b]/40 text-[11px] font-bold uppercase tracking-wider text-[#f0b35e] cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>Store</span>
          <span className="hidden sm:inline text-[#989389]">G</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleCamera();
          }}
          title={`Toggle 1st / 3rd Person Camera [${hud.cameraKeyLabel}]`}
          aria-label="Toggle 1st or 3rd Person Camera"
          data-testid="toggle-camera-btn"
          className="h-9 px-2.5 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/25 text-[11px] font-bold uppercase tracking-wider text-[#ebe6dd] cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>{hud.cameraMode === 'third' ? '3RD' : '1ST'}</span>
          <span className="hidden sm:inline text-[#989389]">{hud.cameraKeyLabel}</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenInstructions();
          }}
          title="Settings, Button Mapping & 4K Visuals [I]"
          aria-label="Open Settings, Button Mapping and 4K FPS"
          className="h-9 px-2.5 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#4ad4ff]/35 text-[11px] font-bold uppercase tracking-wider text-[#4ad4ff] cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>Settings</span>
          <span className="hidden sm:inline text-[#989389]">I</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenAi();
          }}
          title="Gemini Intel, Bookings & Docs [C]"
          aria-label="Open Gemini Support and Docs"
          className="h-9 px-2.5 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/20 text-[11px] font-bold uppercase tracking-wider text-[#d98a2b] cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
        >
          <span>AI Intel</span>
          <span className="hidden sm:inline text-[#989389]">C</span>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleVoice();
          }}
          title="Push-To-Talk Voice [V]"
          aria-label="Toggle Voice Chat"
          className={`w-9 h-9 border flex items-center justify-center cursor-pointer ${
            voiceActive
              ? 'bg-[#21526e] border-[#4ad4ff] text-[#ebe6dd]'
              : 'bg-[#14171a]/90 hover:bg-[#23282d] border-[#ebe6dd]/20 text-[#ebe6dd]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
          </svg>
        </button>

        {onToggleMap && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMap();
            }}
            title={`Toggle Island Map [${hud.mapKeyLabel}]`}
            aria-label="Toggle Island Map"
            data-testid="toggle-map-btn"
            className={`h-9 px-2.5 border text-[11px] font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              mapOpen
                ? 'bg-[#21526e] border-[#4ad4ff] text-[#ebe6dd]'
                : 'bg-[#14171a]/90 hover:bg-[#23282d] border-[#ebe6dd]/20 text-[#ebe6dd]'
            }`}
          >
            <span>Map</span>
            <span className="hidden sm:inline text-[#989389]">{hud.mapKeyLabel}</span>
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          title="Toggle Audio [U]"
          aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
          className="w-9 h-9 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/20 text-[#ebe6dd] flex items-center justify-center cursor-pointer"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#cd412b]" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5zM22 9l-6 6M16 9l6 6" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M11 5L6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7" />
            </svg>
          )}
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenLobby();
          }}
          title="Server Browser & Matchmaking [L]"
          aria-label="Open Server Browser and Lobby"
          className="w-9 h-9 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/20 text-[#ebe6dd] flex items-center justify-center cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="6" rx="1" />
            <rect x="3" y="14" width="18" height="6" rx="1" />
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenOps();
          }}
          title="Ops & Analytics [O]"
          aria-label="Open Ops and Analytics"
          className="w-9 h-9 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/20 text-[#ebe6dd] flex items-center justify-center cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 17l6-6 4 4 8-8" />
            <path d="M17 7h4v4" />
          </svg>
        </button>

        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          title="Pause [Esc]"
          aria-label="Pause Game"
          className="w-9 h-9 bg-[#14171a]/90 hover:bg-[#23282d] border border-[#ebe6dd]/20 text-[#ebe6dd] flex items-center justify-center cursor-pointer"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" />
            <rect x="14" y="5" width="4" height="14" />
          </svg>
        </button>
      </div>

      {/* Top-Right Kill Feed Overlay (below utility toolbar) */}
      <div
        data-testid="kill-feed-overlay"
        className="fixed top-14 right-3 w-72 max-w-[calc(100vw-24px)] pointer-events-none z-10 flex flex-col gap-1"
      >
        <div className="px-2.5 py-1.5 bg-[#111315]/70 border border-[#ebe6dd]/15">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-[#989389] mb-1">
            <span>Kill Feed</span>
            <span className="text-[#cd412b]">Live Telemetry</span>
          </div>
          {killFeed.length === 0 ? (
            <div className="text-[11px] text-[#989389]/80">Awaiting combat eliminations...</div>
          ) : (
            <div className="flex flex-col gap-1">
              {killFeed.slice(0, 5).map((entry) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1 text-[11px] border ${
                    entry.victimIsPlayer
                      ? 'bg-[#cd412b]/22 border-[#e6543c]/55 text-[#ebe6dd]'
                      : 'bg-[#1a1d21]/78 border-[#ebe6dd]/15 text-[#ebe6dd]'
                  }`}
                >
                  <span className="font-bold truncate max-w-[82px] text-[#f0b35e]">
                    {entry.killer}
                  </span>
                  <span className="text-[10px] uppercase tracking-wide text-[#989389] shrink-0">
                    [{entry.weapon}]
                  </span>
                  <span
                    className={`font-bold truncate max-w-[82px] text-right ${
                      entry.victimIsPlayer ? 'text-[#ff7864]' : 'text-[#ebe6dd]'
                    }`}
                  >
                    {entry.victim}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Exact (0, 0) Center Crosshair & Prompt (hidden while radial wheel is open) */}
      {!emoteWheelOpen && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
          <div className="relative w-5 h-5 flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-[#ebe6dd] shadow-[0_0_2px_#000]" />
            {hud.hitmarkerActive && (
              <svg viewBox="0 0 24 24" className="absolute inset-0 w-5 h-5 text-[#e6543c]">
                <path d="M5,5 L9,9 M19,5 L15,9 M5,19 L9,15 M19,19 L15,15" stroke="currentColor" strokeWidth="2.4" />
              </svg>
            )}
          </div>
          {hud.promptText && (
            <div className="mt-4 px-2.5 py-1 bg-[#14171a]/88 border border-[#ebe6dd]/20 text-[11px] font-bold tracking-wider uppercase text-[#ebe6dd] whitespace-nowrap">
              {hud.promptText}
            </div>
          )}
        </div>
      )}

      {/* Persistent Semi-Transparent Global Chat Overlay */}
      <div
        data-testid="global-chat-overlay"
        className={`fixed bottom-36 left-3 w-80 max-w-[calc(100vw-24px)] z-10 flex flex-col border transition-colors ${
          chatOpen
            ? 'bg-[#111315]/92 border-[#4ad4ff]/45 pointer-events-auto'
            : 'bg-[#111315]/78 border-[#ebe6dd]/18 pointer-events-none'
        }`}
      >
        <div className="px-2.5 py-1 border-b border-[#ebe6dd]/12 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-[#b8b3aa]">
          <span>Global Shard Chat</span>
          <span className="text-[#4ad4ff]">{chatOpen ? 'TYPING' : '[ENTER]'}</span>
        </div>
        <div className="px-2.5 py-1.5 flex flex-col gap-1 max-h-32 overflow-y-auto text-xs">
          {chatMessages.length === 0 ? (
            <div className="text-[11px] text-[#c8c3ba]">
              No shard messages yet. Press [Enter] to broadcast.
            </div>
          ) : (
            chatMessages.slice(-6).map((msg) => (
              <div key={msg.id} className="leading-snug break-words text-[11px] text-[#ebe6dd]/95">
                <span className="text-[#989389] font-semibold mr-1">[{msg.platform}]</span>
                <span className="text-[#f0b35e] font-bold mr-1.5">{msg.senderName}:</span>
                <span>{msg.text}</span>
              </div>
            ))
          )}
        </div>
        {chatOpen ? (
          <div className="p-1.5 border-t border-[#ebe6dd]/15 pointer-events-auto">
            <input
              ref={chatInputRef}
              type="text"
              value={draft}
              maxLength={180}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleChatKeyDown}
              aria-label="Global Chat Input"
              placeholder="Broadcast to shard... [Enter to send]"
              className="w-full px-2 py-1 bg-[#0b0d0f] border border-[#4ad4ff]/45 text-xs text-[#ebe6dd] placeholder:text-[#989389] focus:outline-none"
            />
          </div>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleChat(true);
            }}
            className="px-2.5 py-1 border-t border-[#ebe6dd]/10 text-left text-[10px] uppercase tracking-wider text-[#989389] hover:text-[#ebe6dd] pointer-events-auto cursor-pointer"
          >
            Press [Enter] to chat
          </button>
        )}
      </div>

      {/* Bottom-Left: Rust Vitality Bars */}
      <div className="fixed bottom-3 left-3 w-52 flex flex-col gap-1.5 bg-[#14171a]/88 border border-[#ebe6dd]/15 p-2.5">
        {/* HP */}
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 text-[#6b8e4e]" fill="currentColor">
            <path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" />
          </svg>
          <div className="flex-1 h-3 bg-[#0c0e10] relative overflow-hidden">
            <div
              className="h-full bg-[#6b8e4e] transition-[width] duration-150"
              style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
            />
          </div>
          <span className="w-8 text-right text-xs font-extrabold tabular-nums text-[#ebe6dd]">
            {hud.hp}
          </span>
        </div>

        {/* Hunger */}
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 text-[#d98a2b]" fill="currentColor">
            <path d="M12 3c-4 4-6 7.5-6 11a6 6 0 0 0 12 0c0-3.5-2-7-6-11z" />
          </svg>
          <div className="flex-1 h-2 bg-[#0c0e10] overflow-hidden">
            <div
              className="h-full bg-[#d98a2b]"
              style={{ width: `${Math.max(0, Math.min(100, hud.hunger))}%` }}
            />
          </div>
          <span className="w-8 text-right text-[11px] font-bold tabular-nums text-[#ebe6dd]/85">
            {hud.hunger}
          </span>
        </div>

        {/* Thirst */}
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 text-[#4a8db7]" fill="currentColor">
            <path d="M12 2.5L6.5 11.2A6.5 6.5 0 1 0 17.5 11.2L12 2.5z" />
          </svg>
          <div className="flex-1 h-2 bg-[#0c0e10] overflow-hidden">
            <div
              className="h-full bg-[#4a8db7]"
              style={{ width: `${Math.max(0, Math.min(100, hud.thirst))}%` }}
            />
          </div>
          <span className="w-8 text-right text-[11px] font-bold tabular-nums text-[#ebe6dd]/85">
            {hud.thirst}
          </span>
        </div>

        {/* Radiation & Rust Base Indicators */}
        {(hud.rads > 0 || hud.hasSleepingBag || hud.furnaceCount > 0) && (
          <div className="pt-1 border-t border-[#ebe6dd]/10 flex flex-col gap-1">
            {hud.rads > 0 && (
              <div className="flex items-center gap-2">
                <span className="w-8 text-[10px] font-black tracking-wider text-[#e8c638]">
                  RADS
                </span>
                <div className="flex-1 h-1.5 bg-[#0c0e10] overflow-hidden">
                  <div
                    className={`h-full ${hud.rads > 20 ? 'bg-[#e6543c]' : 'bg-[#e8c638]'}`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.rads))}%` }}
                  />
                </div>
                <span className="w-6 text-right text-[10px] font-bold tabular-nums text-[#e8c638]">
                  {hud.rads}
                </span>
              </div>
            )}
            {(hud.hasSleepingBag || hud.furnaceCount > 0) && (
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#989389]">
                <span>{hud.hasSleepingBag ? 'BAG SPAWN SET' : ''}</span>
                <span>{hud.furnaceCount > 0 ? `${hud.furnaceCount} FURNACE` : ''}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom-Center: 6-Slot Hotbar */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-auto">
        {hud.activeEmote && (
          <div
            data-testid="active-emote-banner"
            className="px-3 py-0.5 bg-[#cd412b]/90 border border-[#f0b35e]/70 text-[11px] font-black uppercase tracking-widest text-[#ebe6dd]"
          >
            Emote: {hud.activeEmote}
          </div>
        )}
        {activeTool === 'building_plan' ? (
          <div className="px-3 py-1 bg-[#1b2e3d]/92 border border-[#4ad4ff]/50 text-[11px] font-bold uppercase tracking-wider text-[#d9f4ff]">
            Blueprint: {hud.buildPieceType.replace('_', ' ')} · [LMB / {hud.actionKeyLabel}] Place · [Q / Shift+Scroll] Cycle
          </div>
        ) : (
          <div className="px-2.5 py-0.5 bg-[#14171a]/82 border border-[#ebe6dd]/12 text-[10px] font-bold uppercase tracking-wider text-[#989389]">
            [LMB / {hud.actionKeyLabel}] Fire & Crates · [Scroll] Slots · [Ctrl+Scroll] Zoom · [{hud.cameraKeyLabel}] {hud.cameraMode === 'third' ? '3rd' : '1st'} Cam · Hold [{hud.emoteKeyLabel}] Emotes
          </div>
        )}
        <div className="flex items-center gap-1.5 p-1 bg-[#14171a]/88 border border-[#ebe6dd]/15">
          {hotbar.map((slot, idx) => {
            const isActive = idx === activeSlot;
            return (
              <button
                key={slot.slot}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSlot(idx);
                }}
                aria-label={`Slot ${idx + 1}: ${slot.name}`}
                className={`relative w-13 h-13 flex flex-col items-center justify-center border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#cd412b]/35 border-[#e6543c]'
                    : 'bg-[#1a1e22]/90 hover:bg-[#23282e] border-[#ebe6dd]/12'
                }`}
              >
                <span className="absolute top-0.5 left-1 text-[9px] font-bold text-[#989389] tabular-nums">
                  {idx + 1}
                </span>
                <ToolIcon itemId={slot.itemId} />
                {slot.itemId && slot.count > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[10px] font-extrabold text-[#ebe6dd] tabular-nums">
                    x{slot.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom-Right: Live Resource Counts */}
      <div className="fixed bottom-3 right-3 bg-[#14171a]/88 border border-[#ebe6dd]/15 px-3 py-2 flex items-center gap-3 text-xs">
        <div className="flex flex-col items-center">
          <span className="text-[9px] uppercase tracking-wider text-[#989389]">Wood</span>
          <span className="font-extrabold tabular-nums text-[#d9a76a]" data-testid="res-wood">
            {resources.wood}
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[9px] uppercase tracking-wider text-[#989389]">Stone</span>
          <span className="font-extrabold tabular-nums text-[#b5babf]" data-testid="res-stone">
            {resources.stone}
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[9px] uppercase tracking-wider text-[#989389]">Metal</span>
          <span className="font-extrabold tabular-nums text-[#d48e54]" data-testid="res-metal">
            {resources.metal}
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[9px] uppercase tracking-wider text-[#989389]">Scrap</span>
          <span className="font-extrabold tabular-nums text-[#4ad4ff]" data-testid="res-scrap">
            {resources.scrap}
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[9px] uppercase tracking-wider text-[#989389]">Cloth</span>
          <span className="font-extrabold tabular-nums text-[#6b8e4e]" data-testid="res-cloth">
            {resources.cloth}
          </span>
        </div>
      </div>
    </div>
  );
};
