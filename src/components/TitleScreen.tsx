import React from 'react';
import type { CombatRuleset } from '../game/types';

interface TitleScreenProps {
  serverName: string;
  combatMode: CombatRuleset;
  onChangeCombatMode: (mode: CombatRuleset) => void;
  onStart: () => void;
  onOpenLobby: () => void;
  onOpenOps: () => void;
  onOpenCasino: () => void;
  onOpenInstructions: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  serverName,
  combatMode,
  onChangeCombatMode,
  onStart,
  onOpenLobby,
  onOpenOps,
  onOpenCasino,
  onOpenInstructions,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-12 pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(13,15,17,0.92) 0%, rgba(13,15,17,0.72) 42%, rgba(13,15,17,0.12) 100%)',
      }}
    >
      {/* Top minimal shard badge */}
      <div className="flex items-center gap-3 text-xs tracking-widest uppercase text-[#989389]">
        <span>ACTIVE SHARD · {serverName}</span>
      </div>

      {/* Left-third negative space composition */}
      <div className="max-w-lg my-auto pointer-events-auto">
        <svg
          viewBox="0 0 420 118"
          className="w-full max-w-[400px] mb-5"
          aria-label="OXIDE Survival"
        >
          {/* Industrial emblem gear / radiation hazard mark */}
          <polygon
            points="36,14 64,14 78,38 64,62 36,62 22,38"
            fill="#cd412b"
            stroke="#ebe6dd"
            strokeWidth="2.5"
          />
          <circle cx="50" cy="38" r="11" fill="#111315" stroke="#ebe6dd" strokeWidth="2" />
          <path d="M50 22 L50 30 M50 46 L50 54 M34 38 L42 38 M58 38 L66 38" stroke="#ebe6dd" strokeWidth="2.5" />

          {/* Bold stenciled OXIDE wordmark */}
          <text
            x="94"
            y="53"
            fill="#ebe6dd"
            fontSize="48"
            fontWeight="900"
            letterSpacing="6"
            fontFamily="Inter, system-ui, sans-serif"
          >
            OXIDE
          </text>
          <rect x="94" y="64" width="260" height="3" fill="#cd412b" />
          <text
            x="94"
            y="88"
            fill="#d98a2b"
            fontSize="14"
            fontWeight="700"
            letterSpacing="5.5"
            fontFamily="Inter, system-ui, sans-serif"
          >
            RUST ISLAND SURVIVAL
          </text>
        </svg>

        <div className="flex flex-col gap-3 max-w-xs">
          {/* Rust PvP / PvE Ruleset Selector */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#111417]/90 border border-[#ebe6dd]/20">
            <button
              type="button"
              data-testid="mode-pvp-btn"
              onClick={() => onChangeCombatMode('pvp')}
              className={`py-2 px-2 text-xs font-extrabold uppercase tracking-wider border cursor-pointer transition-colors ${
                combatMode === 'pvp'
                  ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                  : 'bg-[#181c20] border-transparent text-[#989389] hover:text-[#ebe6dd]'
              }`}
            >
              PvP · Official
            </button>
            <button
              type="button"
              data-testid="mode-pve-btn"
              onClick={() => onChangeCombatMode('pve')}
              className={`py-2 px-2 text-xs font-extrabold uppercase tracking-wider border cursor-pointer transition-colors ${
                combatMode === 'pve'
                  ? 'bg-[#6b8e4e] border-[#86ae65] text-[#111315]'
                  : 'bg-[#181c20] border-transparent text-[#989389] hover:text-[#ebe6dd]'
              }`}
            >
              PvE · Co-Op
            </button>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="w-full py-3.5 px-6 bg-[#cd412b] hover:bg-[#e04b33] active:translate-y-[1px] text-[#ebe6dd] font-extrabold tracking-widest uppercase text-sm border border-[#e6543c] transition-colors cursor-pointer text-left flex items-center justify-between"
          >
            <span>Deploy To Island ({combatMode.toUpperCase()})</span>
            <span className="text-xs opacity-80">ENTER</span>
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            className="w-full py-3 px-5 bg-[#1b1f23] hover:bg-[#242a30] text-[#ebe6dd] font-semibold tracking-wider uppercase text-xs border border-[#ebe6dd]/20 transition-colors cursor-pointer text-left flex items-center justify-between"
          >
            <span>Server Browser &amp; Lobby</span>
            <span className="text-[#989389]">L</span>
          </button>

          <button
            type="button"
            onClick={onOpenCasino}
            className="w-full py-3 px-5 bg-[#1b1f23] hover:bg-[#242a30] text-[#f0b35e] font-semibold tracking-wider uppercase text-xs border border-[#d98a2b]/35 transition-colors cursor-pointer text-left flex items-center justify-between"
          >
            <span>Store, 2D Arcade &amp; Rust Casino</span>
            <span className="text-[#989389]">G</span>
          </button>

          <button
            type="button"
            onClick={onOpenInstructions}
            className="w-full py-3 px-5 bg-[#1b1f23] hover:bg-[#242a30] text-[#4ad4ff] font-semibold tracking-wider uppercase text-xs border border-[#4ad4ff]/30 transition-colors cursor-pointer text-left flex items-center justify-between"
          >
            <span>Settings, Controls &amp; 4K/FPS</span>
            <span className="text-[#989389]">I</span>
          </button>

          <button
            type="button"
            onClick={onOpenOps}
            className="w-full py-3 px-5 bg-[#1b1f23] hover:bg-[#242a30] text-[#ebe6dd] font-semibold tracking-wider uppercase text-xs border border-[#ebe6dd]/20 transition-colors cursor-pointer text-left flex items-center justify-between"
          >
            <span>Admin Panel &amp; Analytics</span>
            <span className="text-[#989389]">O</span>
          </button>
        </div>
      </div>

      {/* Single flat control hint line */}
      <div className="w-full text-center text-[11px] sm:text-xs tracking-wider uppercase text-[#ebe6dd]/75 hud-text-shadow">
        WASD Move · E Fire/Open Crates · F 1st/3rd Cam · M Map · X Emotes · B Build · Tab Craft · Esc Pause
      </div>
    </div>
  );
};
