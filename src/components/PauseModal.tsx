import React from 'react';
import type { RunSummary } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onOpenLobby: () => void;
  onOpenOps: () => void;
  onOpenAi: () => void;
  onOpenCasino: () => void;
  onOpenInstructions: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onOpenLobby,
  onOpenOps,
  onOpenAi,
  onOpenCasino,
  onOpenInstructions,
  onQuitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div
        role="dialog"
        aria-label="Game Paused"
        className="w-full max-w-sm bg-[#16191d] border border-[#ebe6dd]/20 p-6 space-y-4 shadow-2xl"
      >
        <div>
          <h2 className="text-lg font-black uppercase tracking-widest text-[#ebe6dd]">
            Deployment Paused
          </h2>
          <p className="text-xs text-[#989389] mt-0.5">
            World simulation remains live on the multiplayer shard.
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
          >
            Resume Survival
          </button>
          <button
            type="button"
            onClick={onOpenCasino}
            className="w-full py-2.5 bg-[#1e2328] hover:bg-[#282f36] text-xs font-bold uppercase tracking-wider text-[#f0b35e] border border-[#d98a2b]/35 cursor-pointer"
          >
            Store, 2D Arcade &amp; Rust Casino
          </button>
          <button
            type="button"
            onClick={onOpenInstructions}
            className="w-full py-2.5 bg-[#1e2328] hover:bg-[#282f36] text-xs font-bold uppercase tracking-wider text-[#4ad4ff] border border-[#4ad4ff]/35 cursor-pointer"
          >
            Custom Instructions &amp; 4K/FPS
          </button>
          <button
            type="button"
            onClick={onOpenAi}
            className="w-full py-2.5 bg-[#1e2328] hover:bg-[#282f36] text-xs font-bold uppercase tracking-wider text-[#d98a2b] border border-[#ebe6dd]/20 cursor-pointer"
          >
            Gemini Intel, Bookings &amp; Docs
          </button>
          <button
            type="button"
            onClick={onOpenLobby}
            className="w-full py-2.5 bg-[#1e2328] hover:bg-[#282f36] text-xs font-bold uppercase tracking-wider text-[#ebe6dd] border border-[#ebe6dd]/20 cursor-pointer"
          >
            Server Browser &amp; Lobby
          </button>
          <button
            type="button"
            onClick={onOpenOps}
            className="w-full py-2.5 bg-[#1e2328] hover:bg-[#282f36] text-xs font-bold uppercase tracking-wider text-[#ebe6dd] border border-[#ebe6dd]/20 cursor-pointer"
          >
            Ops, Security &amp; Analytics
          </button>
          <button
            type="button"
            onClick={onQuitToTitle}
            className="w-full py-2.5 bg-[#121417] hover:bg-[#1b1f23] text-xs font-bold uppercase tracking-wider text-[#989389] border border-[#ebe6dd]/15 cursor-pointer"
          >
            Disconnect To Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  summary: RunSummary;
  onRespawn: () => void;
  onTitle: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  onRespawn,
  onTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-4">
      <div
        role="dialog"
        aria-label="You Were Eliminated"
        className="w-full max-w-md bg-[#16191d] border border-[#cd412b]/50 p-6 space-y-5 shadow-2xl"
      >
        <div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#cd412b]">
            Wounded / Eliminated
          </span>
          <h2 className="text-2xl font-black uppercase tracking-wider text-[#ebe6dd] mt-0.5">
            Respawn At Beach
          </h2>
          {summary.causeOfDeath && (
            <p className="text-xs text-[#989389] mt-1">
              Eliminated by: <strong className="text-[#ebe6dd]">{summary.causeOfDeath}</strong>
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5 tabular-nums">
          <div className="p-3 bg-[#111315] border border-[#ebe6dd]/10">
            <div className="text-[10px] uppercase text-[#989389]">Survived</div>
            <div className="text-lg font-black text-[#ebe6dd]">{summary.timeSurvivedSec}s</div>
          </div>
          <div className="p-3 bg-[#111315] border border-[#ebe6dd]/10">
            <div className="text-[10px] uppercase text-[#989389]">Gathered</div>
            <div className="text-lg font-black text-[#d98a2b]">{summary.resourcesGathered}</div>
          </div>
          <div className="p-3 bg-[#111315] border border-[#ebe6dd]/10">
            <div className="text-[10px] uppercase text-[#989389]">Built</div>
            <div className="text-lg font-black text-[#4ad4ff]">{summary.structuresBuilt}</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRespawn}
            className="w-full py-3 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
          >
            Respawn Now
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2.5 bg-[#121417] hover:bg-[#1b1f23] text-xs font-bold uppercase tracking-wider text-[#989389] border border-[#ebe6dd]/15 cursor-pointer"
          >
            Return To Title
          </button>
        </div>
      </div>
    </div>
  );
};
