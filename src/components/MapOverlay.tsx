import React from 'react';
import type { HudSnapshot } from '../engine/SurvivalWorld';
import { ISLAND_MONUMENTS, worldToMapPercent } from '../game/rules';

interface MapOverlayProps {
  hud: HudSnapshot;
  serverName: string;
  onClose: () => void;
}

const GRID_COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const GRID_ROWS = ['1', '2', '3', '4', '5', '6', '7', '8'];

export const MapOverlay: React.FC<MapOverlayProps> = ({ hud, serverName, onClose }) => {
  const playerMapPos = worldToMapPercent(hud.playerX, hud.playerZ);
  const discoveredSet = new Set(hud.discoveredMonuments);
  const discoveredList = ISLAND_MONUMENTS.filter((m) => discoveredSet.has(m.id));
  const unchartedCount = ISLAND_MONUMENTS.length - discoveredList.length;

  const respawnMapPos =
    hud.respawnX !== null && hud.respawnZ !== null
      ? worldToMapPercent(hud.respawnX, hud.respawnZ)
      : null;

  return (
    <div
      data-testid="map-overlay"
      role="region"
      aria-label="Full-Screen Tactical Island Map"
      className="fixed inset-0 z-20 bg-[#090c0f]/82 backdrop-blur-[2px] flex flex-col justify-between p-4 sm:p-6 pointer-events-none select-none"
    >
      {/* Top Map Header */}
      <div className="w-full max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 bg-[#111519]/95 border border-[#ebe6dd]/20 px-4 py-2.5 shadow-xl">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#6b8e4e] inline-block" />
            <h2 className="text-sm font-black uppercase tracking-widest text-[#ebe6dd]">
              Cobalt Island Map
            </h2>
          </div>
          <span
            className={`px-2 py-0.5 text-[10px] font-black uppercase tracking-wider border ${
              hud.combatMode === 'pve'
                ? 'bg-[#6b8e4e]/20 border-[#6b8e4e]/55 text-[#a8cc8c]'
                : 'bg-[#cd412b]/20 border-[#e6543c]/55 text-[#ff8b78]'
            }`}
          >
            {hud.combatMode.toUpperCase()} RULESET
          </span>
          <span className="hidden md:inline text-xs text-[#989389] truncate max-w-[220px]">
            {serverName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div
            data-testid="map-player-coords"
            className="px-3 py-1 bg-[#0b0e11] border border-[#4ad4ff]/35 font-bold tabular-nums text-[#ebe6dd] flex items-center gap-2.5"
          >
            <span className="text-[#4ad4ff] font-black">GRID {hud.gridCoord}</span>
            <span className="text-[#ebe6dd]/25">|</span>
            <span>X: {hud.playerX.toFixed(1)}</span>
            <span>Y: {hud.playerY.toFixed(1)}</span>
            <span>Z: {hud.playerZ.toFixed(1)}</span>
          </div>

          <span className="px-2 py-1 bg-[#161b20] border border-[#ebe6dd]/15 text-[10px] font-bold uppercase tracking-wider text-[#6b8e4e]">
            LIVE · UNPAUSED
          </span>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onClose();
            }}
            className="pointer-events-auto px-3 py-1 bg-[#1e242a] hover:bg-[#2b333b] border border-[#ebe6dd]/25 text-xs font-extrabold uppercase tracking-wider text-[#ebe6dd] cursor-pointer"
          >
            Close [{hud.mapKeyLabel}]
          </button>
        </div>
      </div>

      {/* Main Map Body + Monument Directory */}
      <div className="w-full max-w-6xl mx-auto my-auto py-3 flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4 min-h-0 flex-1">
        {/* Square Topological Rust Map Board */}
        <div className="relative h-full max-h-[68vh] sm:max-h-[72vh] aspect-square max-w-full bg-[#0d1f2b] border-2 border-[#ebe6dd]/25 shadow-2xl overflow-hidden">
          {/* Topological Island SVG */}
          <svg
            viewBox="0 0 220 220"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            {/* Ocean */}
            <rect x="0" y="0" width="220" height="220" fill="#102736" />
            <circle cx="110" cy="110" r="96" fill="#18394c" opacity="0.55" />

            {/* Island Shoreline & Coastal Sand Ring */}
            <circle cx="110" cy="110" r="87" fill="#c9ad6a" />
            <circle cx="110" cy="110" r="82" fill="#4f6b3c" />

            {/* Northern Arctic Snow Peaks (z <= -16 => svgY <= 94) */}
            <path d="M 32,94 A 82,82 0 0,1 188,94 L 130,94 L 130,55 L 90,55 L 90,94 Z" fill="#d9e5ed" opacity="0.92" />

            {/* Eastern Scorched Desert (x >= 16 => svgX >= 126) */}
            <path d="M 126,90 L 188,90 A 82,82 0 0,1 140,186 L 126,186 Z" fill="#d4ab62" opacity="0.92" />

            {/* Metro City Corridor (|x| < 20, z in -55..20 => svgX 90..130, svgY 55..130) */}
            <rect x="90" y="55" width="40" height="75" rx="3" fill="#5e656b" opacity="0.95" />
            {/* GTA Boulevard Asphalt Strip */}
            <rect x="104.5" y="58" width="11" height="69" fill="#23272b" />
            <line x1="110" y1="60" x2="110" y2="125" stroke="#d9a538" strokeWidth="1" strokeDasharray="3 3" />

            {/* The Dome Radiation Ring at (0, -48) => svg(110, 62) */}
            <circle cx="110" cy="62" r="18" fill="#cd412b" opacity="0.16" stroke="#e8c638" strokeWidth="0.9" strokeDasharray="3 2" />
            {/* Radtown Relay Radiation Ring at (-24, -20) => svg(86, 90) */}
            <circle cx="86" cy="90" r="12" fill="#d98a2b" opacity="0.16" stroke="#e8c638" strokeWidth="0.8" strokeDasharray="2 2" />

            {/* Biome Region Labels */}
            <text x="58" y="64" fill="#172430" fontSize="6" fontWeight="900" letterSpacing="1">ARCTIC SNOW</text>
            <text x="142" y="132" fill="#463214" fontSize="6" fontWeight="900" letterSpacing="1">SCORCHED DESERT</text>
            <text x="48" y="150" fill="#dbe6d2" fontSize="6" fontWeight="900" letterSpacing="1">REDWOOD FOREST</text>
            <text x="95" y="106" fill="#ebe6dd" fontSize="5" fontWeight="800" letterSpacing="0.8">METRO</text>
          </svg>

          {/* Rust-Style A1..H8 Coordinate Grid Overlay */}
          <div className="absolute inset-0 grid grid-cols-8 grid-rows-8 pointer-events-none">
            {GRID_ROWS.map((row) =>
              GRID_COLS.map((col) => {
                const label = `${col}${row}`;
                const isPlayerCell = hud.gridCoord === label;
                return (
                  <div
                    key={label}
                    className={`border border-black/22 relative ${
                      isPlayerCell ? 'bg-[#4ad4ff]/12 ring-1 ring-inset ring-[#4ad4ff]/45' : ''
                    }`}
                  >
                    <span className="absolute top-0.5 left-1 text-[9px] font-bold text-[#ebe6dd]/55 drop-shadow-[0_1px_1px_#000]">
                      {label}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {/* Monument Markers (Discovered vs Uncharted Fog-Of-War) */}
          {ISLAND_MONUMENTS.map((mon) => {
            const pos = worldToMapPercent(mon.x, mon.z);
            const isDiscovered = discoveredSet.has(mon.id);
            if (!isDiscovered) {
              return (
                <div
                  key={mon.id}
                  data-testid={`map-uncharted-${mon.id}`}
                  style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <div className="w-5 h-5 rounded-full bg-[#111315]/85 border border-[#989389]/55 flex items-center justify-center text-[10px] font-black text-[#989389]">
                    ?
                  </div>
                </div>
              );
            }
            return (
              <div
                key={mon.id}
                data-testid={`map-monument-${mon.id}`}
                style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
              >
                <div
                  className={`w-4 h-4 rotate-45 border flex items-center justify-center shadow ${
                    mon.radLevel > 0
                      ? 'bg-[#d98a2b] border-[#ebe6dd]'
                      : 'bg-[#4ad4ff] border-[#111315]'
                  }`}
                >
                  <span className="-rotate-45 text-[8px] font-black text-[#111315]">
                    {mon.radLevel > 0 ? '☢' : '◆'}
                  </span>
                </div>
                <span className="mt-1 px-1.5 py-0.5 bg-[#111315]/90 border border-[#ebe6dd]/25 text-[9px] font-extrabold uppercase tracking-wider text-[#ebe6dd] whitespace-nowrap">
                  {mon.name}
                </span>
              </div>
            );
          })}

          {/* Sleeping Bag Respawn Marker */}
          {respawnMapPos && (
            <div
              data-testid="map-sleeping-bag-marker"
              style={{ left: `${respawnMapPos.leftPct}%`, top: `${respawnMapPos.topPct}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
            >
              <div className="px-1.5 py-0.5 bg-[#6b8e4e] border border-[#ebe6dd] text-[9px] font-black uppercase text-[#111315] whitespace-nowrap">
                BAG
              </div>
            </div>
          )}

          {/* Live Player Directional Marker */}
          <div
            data-testid="map-player-marker"
            style={{ left: `${playerMapPos.leftPct}%`, top: `${playerMapPos.topPct}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
          >
            <div
              className="w-6 h-6 flex items-center justify-center drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]"
              style={{ transform: `rotate(${hud.compassDeg}deg)` }}
            >
              <svg viewBox="0 0 24 24" className="w-5 h-5">
                <polygon
                  points="12,2 20,20 12,16 4,20"
                  fill="#cd412b"
                  stroke="#ebe6dd"
                  strokeWidth="2"
                />
              </svg>
            </div>
            <span className="px-1 bg-[#cd412b] border border-[#ebe6dd]/70 text-[8px] font-black uppercase text-[#ebe6dd]">
              YOU
            </span>
          </div>
        </div>

        {/* Right Side: Monument Directory & Position Intel */}
        <div className="w-full lg:w-80 bg-[#111519]/95 border border-[#ebe6dd]/20 p-4 flex flex-col gap-3 max-h-[68vh] sm:max-h-[72vh] overflow-y-auto oxide-scroll pointer-events-auto">
          <div className="pb-2 border-b border-[#ebe6dd]/15">
            <div className="text-[10px] font-black uppercase tracking-widest text-[#4ad4ff]">
              Live Telemetry &amp; Sector
            </div>
            <div className="mt-1 grid grid-cols-2 gap-2 text-xs">
              <div className="p-2 bg-[#0b0e11] border border-[#ebe6dd]/12">
                <div className="text-[10px] text-[#989389] uppercase">Current Biome</div>
                <div className="font-bold text-[#ebe6dd]">{hud.biomeLabel}</div>
              </div>
              <div className="p-2 bg-[#0b0e11] border border-[#ebe6dd]/12">
                <div className="text-[10px] text-[#989389] uppercase">Heading</div>
                <div className="font-bold text-[#d98a2b] tabular-nums">{hud.compassDeg}°</div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-[#d98a2b]">
              Discovered Monuments ({discoveredList.length}/{ISLAND_MONUMENTS.length})
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {discoveredList.map((mon) => (
              <div
                key={mon.id}
                data-testid={`discovered-card-${mon.id}`}
                className="p-2.5 bg-[#161b20] border border-[#ebe6dd]/15 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#ebe6dd]">{mon.name}</span>
                  {mon.radLevel > 0 ? (
                    <span className="px-1.5 py-0.5 text-[9px] font-black uppercase bg-[#d98a2b]/20 text-[#f0b35e] border border-[#d98a2b]/40">
                      {mon.radLevel} RADS
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 text-[9px] font-bold uppercase bg-[#6b8e4e]/15 text-[#a8cc8c] border border-[#6b8e4e]/35">
                      CLEAR
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#989389]">{mon.subtitle}</div>
                <div className="text-[10px] font-semibold text-[#4ad4ff] tabular-nums">
                  Coords: X {mon.x} · Z {mon.z} ({mon.biome.toUpperCase()})
                </div>
              </div>
            ))}

            {unchartedCount > 0 && (
              <div className="p-2.5 bg-[#0e1215] border border-dashed border-[#ebe6dd]/20 text-[11px] text-[#989389]">
                {unchartedCount} uncharted monument{unchartedCount > 1 ? 's' : ''} marked with{' '}
                <span className="text-[#ebe6dd] font-bold">?</span> — travel into those sectors to discover and chart them.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Live Notice */}
      <div className="w-full text-center text-[11px] font-bold uppercase tracking-widest text-[#ebe6dd]/70">
        WASD movement remains active while map is open · Press [{hud.mapKeyLabel}] to toggle off
      </div>
    </div>
  );
};
