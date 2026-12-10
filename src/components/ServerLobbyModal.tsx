import React, { useEffect, useState } from 'react';
import { filterMatchmakingQueue, pickBestShardForMatchmaking } from '../game/rules';
import type {
  CombatRuleset,
  MatchmakingPlayer,
  PlatformType,
  ServerShard,
  Tournament,
  UserProfile,
} from '../game/types';

interface ServerLobbyModalProps {
  activeServerId: string;
  profile: UserProfile;
  combatMode: CombatRuleset;
  onChangeCombatMode: (mode: CombatRuleset) => void;
  onJoinServer: (server: ServerShard) => void;
  onClose: () => void;
}

export const ServerLobbyModal: React.FC<ServerLobbyModalProps> = ({
  activeServerId,
  profile,
  combatMode,
  onChangeCombatMode,
  onJoinServer,
  onClose,
}) => {
  const [tab, setTab] = useState<'servers' | 'matchmaking' | 'rankings' | 'tournaments'>('servers');
  const [servers, setServers] = useState<ServerShard[]>([]);
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [rulesetFilter, setRulesetFilter] = useState<'ALL' | 'PvP' | 'PvE'>('ALL');
  const [mmMode, setMmMode] = useState<CombatRuleset>(combatMode);
  const [mmQueueFilter, setMmQueueFilter] = useState<'matching' | 'all'>('matching');
  const [queue, setQueue] = useState<MatchmakingPlayer[]>([]);
  const [leaderboard, setLeaderboard] = useState<UserProfile[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [newTourneyName, setNewTourneyName] = useState('');
  const [newTourneyFormat, setNewTourneyFormat] = useState<Tournament['format']>('Squad Arena 4v4');
  const [statusMsg, setStatusMsg] = useState<string>('');

  const fetchAll = async () => {
    try {
      const [sRes, mRes, lRes, tRes] = await Promise.all([
        fetch('/api/servers').then((r) => r.json()),
        fetch('/api/matchmaking').then((r) => r.json()),
        fetch('/api/leaderboard').then((r) => r.json()),
        fetch('/api/tournaments').then((r) => r.json()),
      ]);
      setServers(sRes.servers || []);
      setQueue(mRes.queue || []);
      setLeaderboard(lRes.leaderboard || []);
      setTournaments(tRes.tournaments || []);
    } catch {
      setStatusMsg('Failed to refresh server directory');
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleToggleMatchmaking = async () => {
    const res = await fetch('/api/matchmaking/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: profile.id,
        username: profile.username,
        platform: profile.platform,
        elo: profile.elo,
        mode: mmMode,
      }),
    });
    const data = await res.json();
    setQueue(data.queue || []);
    onChangeCombatMode(mmMode);
    setStatusMsg(
      mmMode === 'pve'
        ? 'PvE Co-Op Survival matchmaking queue updated.'
        : 'PvP Competitive Raid matchmaking queue updated.'
    );
  };

  const handleDeployMatchedShard = () => {
    const best = pickBestShardForMatchmaking(servers, mmMode);
    onChangeCombatMode(mmMode);
    if (best) {
      onJoinServer(best);
    } else {
      setStatusMsg(`Switched active ruleset to ${mmMode.toUpperCase()}.`);
    }
  };

  const handleCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTourneyName.trim()) {
      setStatusMsg('Enter a tournament name first.');
      return;
    }
    const res = await fetch('/api/tournaments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-oxide-role': profile.role,
      },
      body: JSON.stringify({
        name: newTourneyName,
        format: newTourneyFormat,
        prizePool: '$15,000',
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || 'Permission denied');
      return;
    }
    setTournaments(data.tournaments || []);
    setNewTourneyName('');
    setStatusMsg('Tournament created and bracket initialized.');
  };

  const handleAdvanceTournament = async (id: string) => {
    const res = await fetch(`/api/tournaments/${id}/advance`, {
      method: 'POST',
      headers: { 'x-oxide-role': profile.role },
    });
    const data = await res.json();
    if (res.ok) {
      setTournaments(data.tournaments || []);
      setStatusMsg('Tournament round advanced.');
    } else {
      setStatusMsg(data.error || 'Unable to advance tournament.');
    }
  };

  const filteredServers = servers.filter((s) => {
    if (regionFilter !== 'ALL' && s.region !== regionFilter) return false;
    const rule = s.ruleset ?? 'PvP';
    if (rulesetFilter !== 'ALL' && rule !== rulesetFilter) return false;
    return true;
  });

  const platformBadge = (_platform?: string) => {
    return (
      <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-[#d98a2b]/20 border border-[#d98a2b]/50 text-[#f0b35e]">
        STEAM PC · VERIFIED
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-3 sm:p-6">
      <div
        role="dialog"
        aria-label="Dedicated Server Browser and Cross-Platform Lobby"
        className="w-full max-w-5xl bg-[#14171a] border border-[#ebe6dd]/20 shadow-2xl flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#ebe6dd]/15 bg-[#101215]">
          <div>
            <h2 className="text-base font-black uppercase tracking-widest text-[#ebe6dd]">
              Steam PC Client Server Browser &amp; Matchmaking
            </h2>
            <p className="text-xs text-[#989389]">
              Profile Synced: {profile.username} ({profile.platform}) · {profile.elo} ELO · {profile.rankTier}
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
        <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-[#ebe6dd]/10 bg-[#121518]">
          {[
            { id: 'servers', label: 'Dedicated Servers' },
            { id: 'matchmaking', label: 'Cross-Play Matchmaking' },
            { id: 'rankings', label: 'ELO Rankings' },
            { id: 'tournaments', label: 'Tournaments' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                tab === item.id
                  ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                  : 'bg-[#1b1f24] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusMsg && (
          <div className="px-5 py-2 bg-[#1c2833] border-b border-[#4ad4ff]/30 text-xs text-[#b8ecff]">
            {statusMsg}
          </div>
        )}

        {/* Tab Body */}
        <div className="p-5 overflow-y-auto oxide-scroll flex-1">
          {tab === 'servers' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {['ALL', 'NA-West', 'NA-East', 'EU-Central', 'APAC-Tokyo'].map((reg) => (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => setRegionFilter(reg)}
                        className={`px-2.5 py-1 text-[11px] font-bold uppercase border cursor-pointer ${
                          regionFilter === reg
                            ? 'bg-[#2a3138] border-[#d98a2b] text-[#ebe6dd]'
                            : 'bg-[#181c20] border-[#ebe6dd]/15 text-[#989389]'
                        }`}
                      >
                        {reg}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1 pl-2 border-l border-[#ebe6dd]/15">
                    {(['ALL', 'PvP', 'PvE'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRulesetFilter(r)}
                        className={`px-2.5 py-1 text-[11px] font-black uppercase border cursor-pointer ${
                          rulesetFilter === r
                            ? r === 'PvE'
                              ? 'bg-[#6b8e4e] border-[#86ae65] text-[#111315]'
                              : 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                            : 'bg-[#181c20] border-[#ebe6dd]/15 text-[#989389]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={fetchAll}
                  className="px-3 py-1 text-xs font-bold uppercase bg-[#1b1f24] hover:bg-[#252b31] border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                >
                  Refresh
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {filteredServers.map((srv) => {
                  const isCurrent = srv.id === activeServerId;
                  const rule = srv.ruleset ?? 'PvP';
                  return (
                    <div
                      key={srv.id}
                      className={`p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCurrent
                          ? 'bg-[#1f262c] border-[#d98a2b]/60'
                          : 'bg-[#191d21] border-[#ebe6dd]/15'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-[#ebe6dd]">{srv.name}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-black uppercase border ${
                              rule === 'PvE'
                                ? 'bg-[#6b8e4e]/20 text-[#a8cc8c] border-[#6b8e4e]/50'
                                : 'bg-[#cd412b]/20 text-[#ff8b78] border-[#e6543c]/50'
                            }`}
                          >
                            {rule}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#111315] text-[#d98a2b] border border-[#d98a2b]/30">
                            {srv.mode}
                          </span>
                          {srv.antiCheatEnabled && (
                            <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#6b8e4e]/15 text-[#a8cc8c] border border-[#6b8e4e]/40">
                              EAC Protected
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#989389] flex flex-wrap items-center gap-3">
                          <span>Map: {srv.mapName}</span>
                          <span>·</span>
                          <span>Wipe: {srv.wipeCycle}</span>
                          <span>·</span>
                          <span className="tabular-nums">{srv.tickRateHz}Hz Tick</span>
                        </div>
                        <div className="flex items-center gap-1.5 pt-0.5">
                          {srv.crossPlay.map((p) => platformBadge(p))}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right tabular-nums">
                          <div className="text-sm font-black text-[#ebe6dd]">
                            {srv.activePlayers}/{srv.maxPlayers}
                          </div>
                          <div className="text-[11px] text-[#6b8e4e] font-semibold">
                            {srv.pingMs} ms
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onJoinServer(srv)}
                          className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider border cursor-pointer ${
                            isCurrent
                              ? 'bg-[#6b8e4e] border-[#86ae65] text-[#111315]'
                              : 'bg-[#cd412b] hover:bg-[#e04b33] border-[#e6543c] text-[#ebe6dd]'
                          }`}
                        >
                          {isCurrent ? 'Connected' : 'Join Shard'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'matchmaking' && (() => {
            const visibleQueue = filterMatchmakingQueue(
              queue,
              mmQueueFilter === 'all' ? 'all' : mmMode
            );
            const matchedShard = pickBestShardForMatchmaking(servers, mmMode);
            const pveCount = filterMatchmakingQueue(queue, 'pve').length;
            const pvpCount = filterMatchmakingQueue(queue, 'pvp').length;
            return (
              <div className="space-y-4">
                <div className="p-4 bg-[#191d21] border border-[#ebe6dd]/15 flex flex-col gap-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[#ebe6dd]">
                        Steam PC Matchmaking Queue (Solo / Squads)
                      </h3>
                      <p className="text-xs text-[#989389]">
                        Choose PvP Competitive Raid or PvE Co-Op Survival to match teammates and deploy.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="mm-join-btn"
                        onClick={handleToggleMatchmaking}
                        className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider border cursor-pointer ${
                          mmMode === 'pve'
                            ? 'bg-[#6b8e4e] hover:bg-[#7da65d] border-[#93be70] text-[#111315]'
                            : 'bg-[#cd412b] hover:bg-[#e04b33] border-[#e6543c] text-[#ebe6dd]'
                        }`}
                      >
                        {mmMode === 'pve' ? 'Join / Ready PvE Queue' : 'Join / Ready PvP Queue'}
                      </button>
                      <button
                        type="button"
                        data-testid="mm-deploy-btn"
                        onClick={handleDeployMatchedShard}
                        className="px-4 py-2 bg-[#1c2833] hover:bg-[#253645] text-xs font-extrabold uppercase tracking-wider text-[#4ad4ff] border border-[#4ad4ff]/45 cursor-pointer"
                      >
                        Deploy Matched {mmMode.toUpperCase()} Shard
                      </button>
                    </div>
                  </div>

                  {/* PvP / PvE Queue Selector + View Filter */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#ebe6dd]/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#989389]">
                        Queue Mode:
                      </span>
                      <button
                        type="button"
                        data-testid="mm-mode-pvp"
                        onClick={() => {
                          setMmMode('pvp');
                          onChangeCombatMode('pvp');
                        }}
                        className={`px-3 py-1.5 text-xs font-black uppercase tracking-wider border cursor-pointer ${
                          mmMode === 'pvp'
                            ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                            : 'bg-[#121518] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                        }`}
                      >
                        PvP · Raid ({pvpCount})
                      </button>
                      <button
                        type="button"
                        data-testid="mm-mode-pve"
                        onClick={() => {
                          setMmMode('pve');
                          onChangeCombatMode('pve');
                        }}
                        className={`px-3 py-1.5 text-xs font-black uppercase tracking-wider border cursor-pointer ${
                          mmMode === 'pve'
                            ? 'bg-[#6b8e4e] border-[#93be70] text-[#111315]'
                            : 'bg-[#121518] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                        }`}
                      >
                        PvE · Co-Op ({pveCount})
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMmQueueFilter('matching')}
                        className={`px-2.5 py-1 text-[10px] font-bold uppercase border cursor-pointer ${
                          mmQueueFilter === 'matching'
                            ? 'bg-[#2a3138] border-[#4ad4ff] text-[#4ad4ff]'
                            : 'bg-[#121518] border-[#ebe6dd]/15 text-[#989389]'
                        }`}
                      >
                        Show {mmMode.toUpperCase()} Only
                      </button>
                      <button
                        type="button"
                        onClick={() => setMmQueueFilter('all')}
                        className={`px-2.5 py-1 text-[10px] font-bold uppercase border cursor-pointer ${
                          mmQueueFilter === 'all'
                            ? 'bg-[#2a3138] border-[#4ad4ff] text-[#4ad4ff]'
                            : 'bg-[#121518] border-[#ebe6dd]/15 text-[#989389]'
                        }`}
                      >
                        Show All ({queue.length})
                      </button>
                    </div>
                  </div>

                  {matchedShard && (
                    <div className="text-[11px] text-[#989389] flex flex-wrap items-center gap-2">
                      <span>Target Shard:</span>
                      <span className="font-bold text-[#ebe6dd]">{matchedShard.name}</span>
                      <span className="text-[#6b8e4e] font-semibold tabular-nums">
                        ({matchedShard.pingMs} ms)
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleQueue.map((m) => {
                    const mMode = m.mode ?? 'pvp';
                    return (
                      <div
                        key={m.id}
                        data-testid={`mm-player-${m.id}`}
                        className="p-3 bg-[#191d21] border border-[#ebe6dd]/15 flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5">
                          {platformBadge(m.platform)}
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-[#ebe6dd]">{m.username}</span>
                              <span
                                className={`px-1.5 py-0.5 text-[9px] font-black uppercase border ${
                                  mMode === 'pve'
                                    ? 'bg-[#6b8e4e]/20 border-[#6b8e4e]/50 text-[#a8cc8c]'
                                    : 'bg-[#cd412b]/20 border-[#e6543c]/50 text-[#ff8b78]'
                                }`}
                              >
                                {mMode === 'pve' ? 'PVE CO-OP' : 'PVP'}
                              </span>
                            </div>
                            <div className="text-xs text-[#989389] tabular-nums">{m.elo} ELO</div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold uppercase border ${
                            m.ready
                              ? 'bg-[#6b8e4e]/20 border-[#6b8e4e]/50 text-[#a8cc8c]'
                              : 'bg-[#d98a2b]/15 border-[#d98a2b]/40 text-[#f3b664]'
                          }`}
                        >
                          {m.ready ? 'READY' : 'PREPARING'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {tab === 'rankings' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#ebe6dd]/15 text-[#989389] uppercase tracking-wider">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Survivor</th>
                    <th className="py-2 px-3">Platform</th>
                    <th className="py-2 px-3">Tier</th>
                    <th className="py-2 px-3 text-right">ELO</th>
                    <th className="py-2 px-3 text-right">K / D</th>
                    <th className="py-2 px-3 text-right">Built</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ebe6dd]/10 tabular-nums">
                  {leaderboard.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-[#1c2126]">
                      <td className="py-2.5 px-3 font-black text-[#d98a2b]">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-[#ebe6dd]">{row.username}</td>
                      <td className="py-2.5 px-3">{platformBadge(row.platform)}</td>
                      <td className="py-2.5 px-3 text-[#4ad4ff] font-semibold">{row.rankTier}</td>
                      <td className="py-2.5 px-3 text-right font-black text-[#ebe6dd]">{row.elo}</td>
                      <td className="py-2.5 px-3 text-right text-[#989389]">
                        {row.kills} / {row.deaths}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#989389]">{row.structuresBuilt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'tournaments' && (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateTournament}
                className="p-3.5 bg-[#191d21] border border-[#ebe6dd]/15 flex flex-wrap items-end gap-3"
              >
                <div className="flex-1 min-w-[200px]">
                  <label htmlFor="tourney-name" className="block text-[11px] uppercase font-bold text-[#989389] mb-1">
                    New Tournament Name
                  </label>
                  <input
                    id="tourney-name"
                    type="text"
                    value={newTourneyName}
                    onChange={(e) => setNewTourneyName(e.target.value)}
                    placeholder="e.g. Cobalt Ridge Winter Qualifier"
                    className="w-full px-3 py-1.5 bg-[#101215] border border-[#ebe6dd]/20 text-xs text-[#ebe6dd]"
                  />
                </div>
                <div>
                  <label htmlFor="tourney-format" className="block text-[11px] uppercase font-bold text-[#989389] mb-1">
                    Format
                  </label>
                  <select
                    id="tourney-format"
                    value={newTourneyFormat}
                    onChange={(e) => setNewTourneyFormat(e.target.value as Tournament['format'])}
                    className="px-3 py-1.5 bg-[#101215] border border-[#ebe6dd]/20 text-xs text-[#ebe6dd]"
                  >
                    <option value="Squad Arena 4v4">Squad Arena 4v4</option>
                    <option value="Duo Raid">Duo Raid</option>
                    <option value="Solo Survival">Solo Survival</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="px-4 py-1.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-extrabold uppercase tracking-wider text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
                >
                  Create Bracket
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tournaments.map((t) => (
                  <div key={t.id} className="p-4 bg-[#191d21] border border-[#ebe6dd]/15 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-sm text-[#ebe6dd]">{t.name}</h4>
                        <p className="text-xs text-[#989389]">
                          {t.format} · {t.region} · Prize {t.prizePool}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-bold uppercase bg-[#111315] text-[#4ad4ff] border border-[#4ad4ff]/40">
                        {t.status} (R{t.round}/{t.maxRounds})
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {t.participants.map((p) => (
                        <div
                          key={p.teamName}
                          className="flex items-center justify-between text-xs px-2.5 py-1.5 bg-[#121518] border border-[#ebe6dd]/10"
                        >
                          <div className="flex items-center gap-2">
                            {platformBadge(p.platform)}
                            <span className={p.eliminated ? 'line-through text-[#989389]' : 'font-semibold text-[#ebe6dd]'}>
                              {p.teamName}
                            </span>
                          </div>
                          <span className="tabular-nums font-bold text-[#d98a2b]">{p.score} pts</span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleAdvanceTournament(t.id)}
                      className="w-full py-1.5 bg-[#24292f] hover:bg-[#2f363d] text-xs font-bold uppercase tracking-wider text-[#ebe6dd] border border-[#ebe6dd]/20 cursor-pointer"
                    >
                      Advance Bracket Round
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
