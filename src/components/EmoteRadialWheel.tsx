import React, { useEffect } from 'react';
import { EMOTE_OPTIONS, pickRadialEmote } from '../game/rules';
import type { EmoteId } from '../game/types';

interface EmoteRadialWheelProps {
  keyLabel: string;
  hoveredEmote: EmoteId | null;
  onHoverEmote: (emote: EmoteId | null) => void;
  onSelectEmote: (emote: EmoteId) => void;
  onCancel: () => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSectorPath(
  cx: number,
  cy: number,
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarToCartesian(cx, cy, outerR, startDeg);
  const p2 = polarToCartesian(cx, cy, outerR, endDeg);
  const p3 = polarToCartesian(cx, cy, innerR, endDeg);
  const p4 = polarToCartesian(cx, cy, innerR, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function EmoteIcon({ id }: { id: EmoteId }) {
  if (id === 'wave') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M7 13V6a1.5 1.5 0 0 1 3 0v4" />
        <path d="M10 10V4.5a1.5 1.5 0 0 1 3 0V10" />
        <path d="M13 10V5.5a1.5 1.5 0 0 1 3 0V11" />
        <path d="M16 11V8.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-2a1.5 1.5 0 0 1 3 0" />
      </svg>
    );
  }
  if (id === 'dance') {
    return (
      <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="4.5" r="2" />
        <path d="M7 9l5 2 5-3" />
        <path d="M12 11v5l-3.5 5M12 16l4 4" />
        <path d="M4 5v4M20 4v4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="6" r="2.2" />
      <path d="M6 4v6l6 2 6-2V4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 12v5M9.5 21l2.5-4 2.5 4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const SECTOR_BOUNDS: Record<EmoteId, [number, number]> = {
  wave: [-148, -32],
  dance: [-28, 88],
  surrender: [92, 208],
};

export const EmoteRadialWheel: React.FC<EmoteRadialWheelProps> = ({
  keyLabel,
  hoveredEmote,
  onHoverEmote,
  onSelectEmote,
  onCancel,
}) => {
  useEffect(() => {
    const onPointerMove = (e: MouseEvent) => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const next = pickRadialEmote(e.clientX - cx, e.clientY - cy, 22);
      onHoverEmote(next);
    };
    window.addEventListener('mousemove', onPointerMove);
    return () => window.removeEventListener('mousemove', onPointerMove);
  }, [onHoverEmote]);

  const activeOption = EMOTE_OPTIONS.find((o) => o.id === hoveredEmote) ?? null;

  return (
    <div
      data-testid="emote-radial-wheel"
      role="dialog"
      aria-label="Emote Radial Wheel"
      className="fixed inset-0 z-20 flex items-center justify-center bg-black/35 select-none"
    >
      <div className="relative w-[320px] h-[320px] flex items-center justify-center">
        <svg viewBox="0 0 320 320" className="w-full h-full drop-shadow-2xl pointer-events-none">
          <circle
            cx="160"
            cy="160"
            r="146"
            fill="rgba(12, 14, 16, 0.78)"
            stroke="rgba(235, 230, 221, 0.16)"
            strokeWidth="1.5"
          />
          {EMOTE_OPTIONS.map((opt) => {
            const [startDeg, endDeg] = SECTOR_BOUNDS[opt.id];
            const isActive = hoveredEmote === opt.id;
            const path = describeSectorPath(160, 160, 52, 140, startDeg, endDeg);
            return (
              <path
                key={opt.id}
                d={path}
                fill={isActive ? 'rgba(205, 65, 43, 0.86)' : 'rgba(24, 28, 33, 0.92)'}
                stroke={isActive ? '#f0b35e' : 'rgba(235, 230, 221, 0.22)'}
                strokeWidth={isActive ? 2.4 : 1.2}
              />
            );
          })}
          <circle
            cx="160"
            cy="160"
            r="46"
            fill="#111315"
            stroke="rgba(235, 230, 221, 0.22)"
            strokeWidth="1.5"
          />
        </svg>

        {/* Interactive Wedge Buttons positioned at each sector centroid */}
        {EMOTE_OPTIONS.map((opt) => {
          const pos = polarToCartesian(160, 160, 96, opt.angleDeg);
          const isActive = hoveredEmote === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-emote={opt.id}
              onMouseEnter={() => onHoverEmote(opt.id)}
              onClick={() => onSelectEmote(opt.id)}
              style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
              aria-label={opt.label}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-24 py-1.5 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform ${
                isActive ? 'text-[#ebe6dd] scale-105' : 'text-[#c8c2b8] hover:text-[#ebe6dd]'
              }`}
            >
              <EmoteIcon id={opt.id} />
              <span className="text-xs font-black uppercase tracking-wider leading-none">
                {opt.label}
              </span>
              <span className="text-[9px] uppercase tracking-wider opacity-80 leading-none">
                {opt.hint}
              </span>
            </button>
          );
        })}

        {/* Center Hub */}
        <button
          type="button"
          onMouseEnter={() => onHoverEmote(null)}
          onClick={onCancel}
          aria-label="Cancel Emote"
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full flex flex-col items-center justify-center text-center cursor-pointer text-[#ebe6dd]"
        >
          <span className="text-[10px] font-black uppercase tracking-widest text-[#d98a2b]">
            {activeOption ? activeOption.label : 'Emotes'}
          </span>
          <span className="text-[9px] uppercase tracking-wider text-[#989389] mt-0.5">
            {activeOption ? `Rel [${keyLabel}]` : `Hold [${keyLabel}]`}
          </span>
        </button>
      </div>
    </div>
  );
};
