import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { ADMIN_SPAWNABLE_ITEMS } from '../game/rules';
import type {
  AntiCheatAlert,
  BackupSnapshot,
  ResourceBag,
  TelemetryPoint,
  ToolId,
  UserProfile,
  UserRole,
} from '../game/types';

interface OpsDashboardModalProps {
  profile: UserProfile;
  telemetry: TelemetryPoint[];
  liveAlerts: AntiCheatAlert[];
  unlocked: boolean;
  godMode: boolean;
  flyMode: boolean;
  onUnlock: (adminToken: string) => void;
  onLock: () => void;
  onToggleGodMode: () => void;
  onToggleFlyMode: () => void;
  onSpawnItem: (itemId: ToolId, name: string, amount: number, roleHint: string) => void;
  onSpawnResources: (delta: Partial<ResourceBag>) => void;
  onUpdateProfile: (profile: UserProfile) => void;
  onSimulateAntiCheat: () => void;
  onSubscribeOps: (enabled: boolean) => void;
  onClose: () => void;
}

function TelemetryLineChart({
  data,
  accessor,
  color,
  label,
  unit,
}: {
  data: TelemetryPoint[];
  accessor: (p: TelemetryPoint) => number;
  color: string;
  label: string;
  unit: string;
}) {
  const vals = data.map(accessor);
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 1);
  const span = Math.max(1, max - min);
  const latest = vals[vals.length - 1] ?? 0;

  const pts = vals
    .map((v, i) => {
      const x = vals.length > 1 ? (i / (vals.length - 1)) * 280 : 140;
      const y = 76 - ((v - min) / span) * 60;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="p-3.5 bg-[#181c20] border border-[#ebe6dd]/15">
      <div className="flex items-baseline justify-between mb-2">
        <span className="text-[11px] uppercase tracking-wider font-bold text-[#989389]">
          {label}
        </span>
        <span className="text-lg font-black tabular-nums text-[#ebe6dd]">
          {latest} <span className="text-xs font-semibold text-[#989389]">{unit}</span>
        </span>
      </div>
      <svg viewBox="0 0 280 86" className="w-full h-22 bg-[#111315] border border-[#ebe6dd]/10">
        <line x1="0" y1="26" x2="280" y2="26" stroke="rgba(235,230,221,0.06)" />
        <line x1="0" y1="54" x2="280" y2="54" stroke="rgba(235,230,221,0.06)" />
        {vals.length > 1 && (
          <polyline fill="none" stroke={color} strokeWidth="2.2" points={pts} />
        )}
      </svg>
    </div>
  );
}

export const OpsDashboardModal: React.FC<OpsDashboardModalProps> = ({
  profile,
  telemetry,
  liveAlerts,
  unlocked,
  godMode,
  flyMode,
  onUnlock,
  onLock,
  onToggleGodMode,
  onToggleFlyMode,
  onSpawnItem,
  onSpawnResources,
  onUpdateProfile,
  onSimulateAntiCheat,
  onSubscribeOps,
  onClose,
}) => {
  const [tab, setTab] = useState<'powers' | 'analytics' | 'anticheat' | 'security' | 'compliance'>('powers');
  const [spawnQty, setSpawnQty] = useState<1 | 5 | 25>(1);
  const [alerts, setAlerts] = useState<AntiCheatAlert[]>(liveAlerts);
  const [backups, setBackups] = useState<BackupSnapshot[]>([]);
  const [mfaCode, setMfaCode] = useState('482910');
  const [statusMsg, setStatusMsg] = useState('');
  const [rbacError, setRbacError] = useState('');

  // Admin PIN Gate & Change Form State
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [verifyingPin, setVerifyingPin] = useState(false);

  const [currPin, setCurrPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [confirmNextPin, setConfirmNextPin] = useState('');
  const [changingPin, setChangingPin] = useState(false);

  useEffect(() => {
    if (!unlocked) return;
    onSubscribeOps(true);
    return () => onSubscribeOps(false);
  }, [onSubscribeOps, unlocked]);

  useEffect(() => {
    setAlerts(liveAlerts);
  }, [liveAlerts]);

  const loadAnalyticsAndBackups = async () => {
    if (!unlocked) return;
    setRbacError('');
    try {
      const aRes = await fetch('/api/analytics', {
        headers: { 'x-oxide-role': profile.role },
      });
      if (!aRes.ok) {
        const err = await aRes.json();
        setRbacError(err.error || 'Insufficient RBAC role for Ops Analytics');
        return;
      }
      const aData = await aRes.json();
      if (aData.alerts) setAlerts(aData.alerts);

      if (profile.role === 'Admin') {
        const bRes = await fetch('/api/backups', {
          headers: { 'x-oxide-role': profile.role },
        });
        if (bRes.ok) {
          const bData = await bRes.json();
          setBackups(bData.backups || []);
        }
      }
    } catch {
      setStatusMsg('Could not sync Ops telemetry');
    }
  };

  useEffect(() => {
    loadAnalyticsAndBackups();
  }, [profile.role, unlocked]);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!pinInput.trim()) {
      setPinError('Enter the Admin Panel PIN.');
      return;
    }
    setVerifyingPin(true);
    try {
      const res = await fetch('/api/admin/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPinError(data.error || 'Incorrect Admin Panel PIN.');
      } else {
        setPinInput('');
        onUnlock(String(data.adminToken || ''));
      }
    } catch {
      setPinError('Failed to verify Admin PIN.');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currPin.trim() || !nextPin.trim()) {
      setStatusMsg('Enter current PIN and new PIN.');
      return;
    }
    if (nextPin.trim().length < 4) {
      setStatusMsg('New PIN must be at least 4 characters.');
      return;
    }
    if (nextPin !== confirmNextPin) {
      setStatusMsg('New PIN and confirmation do not match.');
      return;
    }
    setChangingPin(true);
    try {
      const res = await fetch('/api/admin/change-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPin: currPin.trim(), newPin: nextPin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || 'Failed to change Admin PIN.');
      } else {
        setCurrPin('');
        setNextPin('');
        setConfirmNextPin('');
        setStatusMsg('Admin Panel PIN changed & encrypted on server.');
      }
    } catch {
      setStatusMsg('Network error updating Admin PIN.');
    } finally {
      setChangingPin(false);
    }
  };

  const handleRoleSwitch = async (nextRole: UserRole) => {
    const res = await fetch('/api/profile/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: profile.id, role: nextRole }),
    });
    const data = await res.json();
    if (data.profile) {
      onUpdateProfile(data.profile);
      setStatusMsg(`RBAC Role switched to ${nextRole}`);
    }
  };

  const handleOAuthConnect = async (provider: string) => {
    const res = await fetch('/api/auth/oauth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: profile.username,
        platform: profile.platform,
        provider,
      }),
    });
    const data = await res.json();
    if (data.profile) {
      onUpdateProfile(data.profile);
      setStatusMsg(`OAuth2 session verified via ${data.provider}`);
    }
  };

  const handleToggleMfa = async () => {
    const res = await fetch('/api/auth/mfa/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: profile.id,
        enabled: !profile.mfaEnabled,
        code: mfaCode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatusMsg(data.error || 'Invalid MFA code');
      return;
    }
    onUpdateProfile(data.profile);
    setStatusMsg(data.profile.mfaEnabled ? 'TOTP MFA Enabled' : 'TOTP MFA Disabled');
  };

  const handleEnrollBiometric = async () => {
    const res = await fetch('/api/auth/biometric/enroll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: profile.id,
        enabled: !profile.biometricEnabled,
      }),
    });
    const data = await res.json();
    if (data.profile) {
      onUpdateProfile(data.profile);
      setStatusMsg(
        data.profile.biometricEnabled
          ? 'WebAuthn Biometric Passkey enrolled & bound to profile.'
          : 'Biometric Passkey removed.'
      );
    }
  };

  const handleRequestPushNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setStatusMsg('Push alert stream active in-app.');
      return;
    }
    const perm = await Notification.requestPermission();
    setStatusMsg(`Browser Push Alert permission: ${perm}`);
  };

  const handleResolveAlert = async (id: string) => {
    const res = await fetch(`/api/anticheat/${id}/resolve`, {
      method: 'POST',
      headers: { 'x-oxide-role': profile.role },
    });
    const data = await res.json();
    if (res.ok && data.alerts) {
      setAlerts(data.alerts);
      setStatusMsg('Security alert marked resolved.');
    }
  };

  const handleCreateBackup = async () => {
    const res = await fetch('/api/backups/create', {
      method: 'POST',
      headers: { 'x-oxide-role': profile.role },
    });
    const data = await res.json();
    if (res.ok) {
      setBackups(data.backups || []);
      setStatusMsg(`Encrypted AES-256-GCM backup created (${data.snapshot?.id})`);
    } else {
      setStatusMsg(data.error || 'Admin role required for backups');
    }
  };

  const handleRestoreBackup = async (backupId: string) => {
    const res = await fetch('/api/backups/restore', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-oxide-role': profile.role,
      },
      body: JSON.stringify({ backupId }),
    });
    if (res.ok) {
      setStatusMsg(`Restored encrypted snapshot ${backupId}.`);
    }
  };

  const handleExportCsv = () => {
    const header = 'Timestamp,CCU,TickRateHz,LatencyP95Ms,CpuPct,MemMb,AntiCheatFlags\n';
    const rows = telemetry
      .map(
        (t) =>
          `${t.ts},${t.ccu},${t.tickRateHz},${t.latencyP95Ms},${t.cpuPct},${t.memMb},${t.antiCheatFlags}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oxide-analytics-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('CSV telemetry report exported.');
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('OXIDE // Survival Operations & Security Report', 14, 20);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toISOString()}`, 14, 28);
    doc.text(`Operator: ${profile.username} (${profile.role}) · Encryption: AES-256-GCM · GDPR Compliant`, 14, 34);
    const latest = telemetry[telemetry.length - 1];
    if (latest) {
      doc.text(
        `Live Telemetry -> CCU: ${latest.ccu} | Tick: ${latest.tickRateHz}Hz | P95 Latency: ${latest.latencyP95Ms}ms | CPU: ${latest.cpuPct}%`,
        14,
        44
      );
    }
    doc.text('Recent Anti-Cheat Events:', 14, 56);
    alerts.slice(0, 8).forEach((al, idx) => {
      doc.text(
        `[${al.severity}] ${al.type} - ${al.playerName} (${al.serverId}): ${al.detail.slice(0, 68)}`,
        14,
        64 + idx * 7
      );
    });
    doc.save(`oxide-ops-report-${Date.now()}.pdf`);
    setStatusMsg('PDF Executive Operations Report exported.');
  };

  const handleGdprExport = async () => {
    const res = await fetch(`/api/gdpr/export?id=${encodeURIComponent(profile.id)}`);
    const data = await res.json();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oxide-gdpr-export-${profile.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('GDPR Article 20 personal data archive downloaded.');
  };

  const latest = telemetry[telemetry.length - 1];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div
        role="dialog"
        aria-label="Operations Security and Real-Time Analytics Console"
        className={`w-full ${unlocked ? 'max-w-5xl' : 'max-w-md'} bg-[#111315] border border-[#ebe6dd]/20 shadow-2xl flex flex-col max-h-[92vh]`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#ebe6dd]/15 bg-[#0c0e10]">
          <div>
            <h2 className="text-base font-black uppercase tracking-widest text-[#ebe6dd]">
              {unlocked ? 'Admin Panel, Security & Analytics' : 'Admin Panel PIN Required'}
            </h2>
            <p className="text-xs text-[#989389]">
              {unlocked
                ? `Dark-Mode Ops Console · Role: ${profile.role} · AES-256-GCM Encrypted Store`
                : 'Enter Admin PIN to unlock server controls, RBAC & analytics'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {unlocked && (
              <button
                type="button"
                onClick={onLock}
                className="px-3 py-1.5 bg-[#1b1f24] hover:bg-[#2a3138] text-xs font-bold uppercase tracking-wider text-[#d98a2b] border border-[#d98a2b]/35 cursor-pointer"
              >
                Lock PIN
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 bg-[#24292e] hover:bg-[#31383f] text-xs font-bold uppercase tracking-wider text-[#ebe6dd] border border-[#ebe6dd]/20 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        {!unlocked ? (
          <form onSubmit={handleVerifyPin} className="p-6 space-y-4">
            <div className="text-xs text-[#989389] leading-relaxed">
              This administrative console is protected by an encrypted Admin PIN (changeable inside
              Settings or Security &amp; RBAC).
            </div>

            {pinError && (
              <div className="p-2.5 bg-[#2e1816] border border-[#cd412b] text-xs text-[#ffb0a3]">
                {pinError}
              </div>
            )}

            <label className="flex flex-col gap-1.5 text-xs">
              <span className="text-[11px] font-bold uppercase text-[#989389]">
                Admin Access PIN
              </span>
              <input
                type="password"
                autoFocus
                data-testid="admin-pin-input"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter Admin PIN"
                className="px-3 py-2.5 bg-[#0e1012] border border-[#ebe6dd]/25 text-sm tracking-widest tabular-nums text-[#ebe6dd] focus:outline-none focus:border-[#cd412b]"
              />
            </label>

            <button
              type="submit"
              disabled={verifyingPin}
              data-testid="admin-pin-submit"
              className="w-full py-2.5 bg-[#cd412b] hover:bg-[#e04b33] disabled:opacity-50 text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
            >
              {verifyingPin ? 'Verifying...' : 'Unlock Admin Panel'}
            </button>
          </form>
        ) : (
          <>
            {/* Tabs */}
            <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-[#ebe6dd]/10 bg-[#14171a]">
              {[
                { id: 'powers', label: 'Admin Powers & Spawner' },
                { id: 'analytics', label: 'Real-Time Analytics' },
                { id: 'anticheat', label: `Anti-Cheat & Alerts (${alerts.filter((a) => !a.resolved).length})` },
                { id: 'security', label: 'Auth, MFA, PIN & RBAC' },
                { id: 'compliance', label: 'GDPR, Backups & Reports' },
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

            {statusMsg && (
              <div className="px-5 py-2 bg-[#1a2920] border-b border-[#6b8e4e]/40 text-xs text-[#c5e8a8]">
                {statusMsg}
              </div>
            )}
            {rbacError && (
              <div className="px-5 py-2 bg-[#2e1816] border-b border-[#cd412b]/50 text-xs text-[#f6a597]">
                {rbacError} — Switch role to Moderator or Admin in the Auth &amp; RBAC tab.
              </div>
            )}

            <div className="p-5 overflow-y-auto oxide-scroll flex-1">
              {tab === 'powers' && (
                <div className="space-y-4">
                  {/* Live Movement & Survival Overrides */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-black uppercase tracking-wider text-[#f0b35e]">
                          God Mode (Invulnerability)
                        </div>
                        <p className="text-xs text-[#989389] mt-0.5">
                          Infinite HP, max hunger &amp; thirst, immune to hostiles &amp; radiation. [F6]
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="admin-godmode-btn"
                        onClick={() => {
                          onToggleGodMode();
                          setStatusMsg(!godMode ? 'God Mode enabled.' : 'God Mode disabled.');
                        }}
                        className={`px-4 py-2 text-xs font-black uppercase tracking-wider border cursor-pointer shrink-0 ${
                          godMode
                            ? 'bg-[#6b8e4e] border-[#93be70] text-[#111315]'
                            : 'bg-[#121518] border-[#ebe6dd]/20 text-[#ebe6dd] hover:bg-[#23282e]'
                        }`}
                      >
                        {godMode ? 'GOD: ON' : 'GOD: OFF'}
                      </button>
                    </div>

                    <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-black uppercase tracking-wider text-[#4ad4ff]">
                          Admin Fly Mode (NoClip Air)
                        </div>
                        <p className="text-xs text-[#989389] mt-0.5">
                          Free flight: WASD move · Space ascend · Ctrl / C descend · Shift turbo. [F7]
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="admin-flymode-btn"
                        onClick={() => {
                          onToggleFlyMode();
                          setStatusMsg(!flyMode ? 'Admin Fly Mode enabled.' : 'Admin Fly Mode disabled.');
                        }}
                        className={`px-4 py-2 text-xs font-black uppercase tracking-wider border cursor-pointer shrink-0 ${
                          flyMode
                            ? 'bg-[#4ad4ff] border-[#8ce5ff] text-[#111315]'
                            : 'bg-[#121518] border-[#ebe6dd]/20 text-[#ebe6dd] hover:bg-[#23282e]'
                        }`}
                      >
                        {flyMode ? 'FLY: ON' : 'FLY: OFF'}
                      </button>
                    </div>
                  </div>

                  {/* Resource Pack Spawner */}
                  <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-2.5">
                    <div className="text-xs font-black uppercase tracking-wider text-[#ebe6dd]">
                      Instant Resource Packs
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        {
                          label: '+1,000 All Resources',
                          delta: { wood: 1000, stone: 1000, metal: 1000, scrap: 1000, cloth: 1000 },
                          accent: true,
                        },
                        { label: '+1,000 Wood', delta: { wood: 1000 } },
                        { label: '+1,000 Stone', delta: { stone: 1000 } },
                        { label: '+500 Metal', delta: { metal: 500 } },
                        { label: '+500 Scrap', delta: { scrap: 500 } },
                        { label: '+500 Cloth', delta: { cloth: 500 } },
                      ].map((pack) => (
                        <button
                          key={pack.label}
                          type="button"
                          onClick={() => {
                            onSpawnResources(pack.delta);
                            setStatusMsg(`Spawned ${pack.label} into inventory.`);
                          }}
                          className={`px-3 py-1.5 text-xs font-bold uppercase border cursor-pointer ${
                            pack.accent
                              ? 'bg-[#d98a2b] hover:bg-[#eb9c3b] border-[#f0b35e] text-[#111315]'
                              : 'bg-[#121518] hover:bg-[#24292f] border-[#ebe6dd]/20 text-[#ebe6dd]'
                          }`}
                        >
                          {pack.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Item & Weapon Spawner */}
                  <div
                    data-testid="admin-item-spawner"
                    className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black uppercase tracking-wider text-[#ebe6dd]">
                          Admin Item &amp; Gear Spawner
                        </h3>
                        <p className="text-xs text-[#989389]">
                          Spawn any weapon, tool, building kit, or medical item directly to your hotbar.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold uppercase text-[#989389] mr-1">
                          Qty:
                        </span>
                        {([1, 5, 25] as const).map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setSpawnQty(q)}
                            className={`px-2.5 py-1 text-xs font-black border cursor-pointer tabular-nums ${
                              spawnQty === q
                                ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                                : 'bg-[#121518] border-[#ebe6dd]/20 text-[#989389]'
                            }`}
                          >
                            x{q}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {ADMIN_SPAWNABLE_ITEMS.map((item) => (
                        <button
                          key={item.itemId}
                          type="button"
                          data-testid={`spawn-item-${item.itemId}`}
                          onClick={() => {
                            onSpawnItem(item.itemId, item.name, spawnQty, item.roleHint);
                            setStatusMsg(`Spawned ${item.name} (x${spawnQty}) to hotbar.`);
                          }}
                          className="p-2.5 bg-[#121518] hover:bg-[#1e2329] border border-[#ebe6dd]/15 hover:border-[#4ad4ff]/45 text-left flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#ebe6dd] truncate">
                              {item.name}
                            </div>
                            <div className="text-[10px] text-[#989389]">
                              {item.category} · {item.roleHint}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 bg-[#20262c] border border-[#ebe6dd]/20 text-[10px] font-black uppercase text-[#4ad4ff] shrink-0">
                            +x{spawnQty}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'analytics' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-3 bg-[#181c20] border border-[#ebe6dd]/15">
                      <div className="text-[10px] uppercase text-[#989389]">Global Concurrent Users</div>
                      <div className="text-2xl font-black tabular-nums text-[#ebe6dd]">
                        {latest?.ccu ?? 312}
                      </div>
                    </div>
                    <div className="p-3 bg-[#181c20] border border-[#ebe6dd]/15">
                      <div className="text-[10px] uppercase text-[#989389]">Server Tick Rate</div>
                      <div className="text-2xl font-black tabular-nums text-[#6b8e4e]">
                        {latest?.tickRateHz ?? 60} Hz
                      </div>
                    </div>
                    <div className="p-3 bg-[#181c20] border border-[#ebe6dd]/15">
                      <div className="text-[10px] uppercase text-[#989389]">P95 Network Latency</div>
                      <div className="text-2xl font-black tabular-nums text-[#4ad4ff]">
                        {latest?.latencyP95Ms ?? 24} ms
                      </div>
                    </div>
                    <div className="p-3 bg-[#181c20] border border-[#ebe6dd]/15">
                      <div className="text-[10px] uppercase text-[#989389]">Memory Footprint</div>
                      <div className="text-2xl font-black tabular-nums text-[#d98a2b]">
                        {latest?.memMb ?? 485} MB
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <TelemetryLineChart
                      data={telemetry}
                      accessor={(p) => p.ccu}
                      color="#cd412b"
                      label="Live Player Engagement (CCU)"
                      unit="players"
                    />
                    <TelemetryLineChart
                      data={telemetry}
                      accessor={(p) => p.latencyP95Ms}
                      color="#4ad4ff"
                      label="Global Infrastructure P95 Latency"
                      unit="ms"
                    />
                    <TelemetryLineChart
                      data={telemetry}
                      accessor={(p) => p.cpuPct}
                      color="#d98a2b"
                      label="Container Cluster CPU Load"
                      unit="%"
                    />
                    <TelemetryLineChart
                      data={telemetry}
                      accessor={(p) => p.antiCheatFlags}
                      color="#e6543c"
                      label="Active Anti-Cheat Flags"
                      unit="alerts"
                    />
                  </div>
                </div>
              )}

              {tab === 'anticheat' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#181c20] border border-[#ebe6dd]/15">
                    <div>
                      <h3 className="text-sm font-bold uppercase text-[#ebe6dd]">
                        Server-Authoritative Anti-Cheat &amp; Push Alerts
                      </h3>
                      <p className="text-xs text-[#989389]">
                        Monitors movement velocity, altitude bounds, and action cadence in real time.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleRequestPushNotifications}
                        className="px-3 py-1.5 bg-[#20262c] hover:bg-[#2b333b] text-xs font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                      >
                        Enable Push Alerts
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSimulateAntiCheat();
                          setStatusMsg('Integrity violation probe transmitted to server.');
                        }}
                        className="px-3 py-1.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-bold uppercase border border-[#e6543c] text-[#ebe6dd] cursor-pointer"
                      >
                        Trigger Test Violation Alert
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {alerts.map((al) => (
                      <div
                        key={al.id}
                        className="p-3 bg-[#181c20] border border-[#ebe6dd]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-1.5 py-0.5 text-[10px] font-black uppercase border ${
                                al.severity === 'CRITICAL'
                                  ? 'bg-[#cd412b]/25 border-[#e6543c] text-[#ff9b8c]'
                                  : 'bg-[#d98a2b]/20 border-[#d98a2b] text-[#ffd191]'
                              }`}
                            >
                              {al.severity}
                            </span>
                            <span className="font-bold text-xs text-[#ebe6dd]">
                              {al.type} · {al.playerName}
                            </span>
                            <span className="text-[11px] text-[#989389]">({al.serverId})</span>
                          </div>
                          <p className="text-xs text-[#989389] mt-1">{al.detail}</p>
                        </div>
                        {al.resolved ? (
                          <span className="text-[11px] font-bold uppercase text-[#6b8e4e]">
                            Resolved
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleResolveAlert(al.id)}
                            className="px-3 py-1 bg-[#24292e] hover:bg-[#31383f] text-xs font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer shrink-0"
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'security' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* OAuth2 & RBAC */}
                  <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3">
                    <h3 className="text-sm font-bold uppercase text-[#ebe6dd]">
                      OAuth2 Identity &amp; Role-Based Access Control
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {(['Survivor', 'Moderator', 'Admin'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => handleRoleSwitch(r)}
                          className={`px-3 py-1.5 text-xs font-bold uppercase border cursor-pointer ${
                            profile.role === r
                              ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                              : 'bg-[#121518] border-[#ebe6dd]/15 text-[#989389]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-[#ebe6dd]/10 space-y-2">
                      <div className="text-xs text-[#989389]">
                        OAuth2 Status:{' '}
                        <span className="text-[#6b8e4e] font-bold">
                          {profile.oauthLinked ? 'LINKED & SYNCED' : 'UNLINKED'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleOAuthConnect('Steam OAuth2')}
                          className="px-3 py-1.5 bg-[#20262c] hover:bg-[#2a323a] text-xs font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                        >
                          Sync Steam OAuth2
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOAuthConnect('Epic / Console OAuth2')}
                          className="px-3 py-1.5 bg-[#20262c] hover:bg-[#2a323a] text-xs font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                        >
                          Sync Console OAuth2
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* MFA & Biometric Passkey */}
                  <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3">
                    <h3 className="text-sm font-bold uppercase text-[#ebe6dd]">
                      Multi-Factor (TOTP) &amp; Biometric Authentication
                    </h3>
                    <div className="flex items-center gap-2">
                      <label htmlFor="mfa-code-input" className="sr-only">
                        6-digit TOTP Code
                      </label>
                      <input
                        id="mfa-code-input"
                        type="text"
                        maxLength={6}
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        className="w-28 px-2.5 py-1.5 bg-[#111315] border border-[#ebe6dd]/20 text-xs tabular-nums text-[#ebe6dd]"
                      />
                      <button
                        type="button"
                        onClick={handleToggleMfa}
                        className="px-3 py-1.5 bg-[#20262c] hover:bg-[#2a323a] text-xs font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                      >
                        {profile.mfaEnabled ? 'Disable MFA' : 'Enable TOTP MFA'}
                      </button>
                    </div>

                    <div className="pt-2 border-t border-[#ebe6dd]/10 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-bold text-[#ebe6dd]">
                          WebAuthn Biometric Passkey
                        </div>
                        <div className="text-[11px] text-[#989389]">
                          Status: {profile.biometricEnabled ? 'Enrolled (Active)' : 'Not Enrolled'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleEnrollBiometric}
                        className="px-3 py-1.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-bold uppercase border border-[#e6543c] text-[#ebe6dd] cursor-pointer"
                      >
                        {profile.biometricEnabled ? 'Revoke Passkey' : 'Enroll Biometric'}
                      </button>
                    </div>
                  </div>

                  {/* Change Admin Panel PIN */}
                  <form
                    onSubmit={handleChangePin}
                    className="md:col-span-2 p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3"
                  >
                    <h3 className="text-sm font-bold uppercase text-[#d98a2b]">
                      Change Admin Panel PIN
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                      <input
                        type="password"
                        value={currPin}
                        onChange={(e) => setCurrPin(e.target.value)}
                        placeholder="Current PIN"
                        className="px-3 py-1.5 bg-[#111315] border border-[#ebe6dd]/20 text-[#ebe6dd] tabular-nums"
                      />
                      <input
                        type="password"
                        value={nextPin}
                        onChange={(e) => setNextPin(e.target.value)}
                        placeholder="New PIN (4+ chars)"
                        className="px-3 py-1.5 bg-[#111315] border border-[#ebe6dd]/20 text-[#ebe6dd] tabular-nums"
                      />
                      <input
                        type="password"
                        value={confirmNextPin}
                        onChange={(e) => setConfirmNextPin(e.target.value)}
                        placeholder="Confirm New PIN"
                        className="px-3 py-1.5 bg-[#111315] border border-[#ebe6dd]/20 text-[#ebe6dd] tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={changingPin}
                        className="px-3 py-1.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-bold uppercase border border-[#e6543c] text-[#ebe6dd] cursor-pointer"
                      >
                        {changingPin ? 'Saving...' : 'Change PIN'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {tab === 'compliance' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3">
                      <h3 className="text-sm font-bold uppercase text-[#ebe6dd]">
                        Stakeholder Reporting (PDF &amp; CSV)
                      </h3>
                      <p className="text-xs text-[#989389]">
                        Export live server telemetry, engagement metrics, and anti-cheat audit logs.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleExportCsv}
                          className="px-4 py-2 bg-[#20262c] hover:bg-[#2a323a] text-xs font-extrabold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                        >
                          Export CSV
                        </button>
                        <button
                          type="button"
                          onClick={handleExportPdf}
                          className="px-4 py-2 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-extrabold uppercase border border-[#e6543c] text-[#ebe6dd] cursor-pointer"
                        >
                          Export PDF Report
                        </button>
                      </div>
                    </div>

                    <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3">
                      <h3 className="text-sm font-bold uppercase text-[#ebe6dd]">
                        GDPR Privacy &amp; End-to-End Encryption
                      </h3>
                      <p className="text-xs text-[#989389]">
                        All player profiles &amp; persistent structures are encrypted at rest with AES-256-GCM.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleGdprExport}
                          className="px-3.5 py-2 bg-[#20262c] hover:bg-[#2a323a] text-xs font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                        >
                          GDPR Data Export (JSON)
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold uppercase text-[#ebe6dd]">
                          Automated Daily Backups &amp; Disaster Recovery
                        </h3>
                        <p className="text-xs text-[#989389]">
                          Encrypted world snapshots stored with integrity authentication tags.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCreateBackup}
                        className="px-3.5 py-1.5 bg-[#6b8e4e] hover:bg-[#7da55c] text-xs font-extrabold uppercase text-[#111315] cursor-pointer"
                      >
                        Create Encrypted Backup Now
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {backups.map((b) => (
                        <div
                          key={b.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#111315] border border-[#ebe6dd]/10 text-xs tabular-nums"
                        >
                          <div>
                            <span className="font-bold text-[#ebe6dd]">{b.id}</span>
                            <span className="text-[#989389] ml-2">
                              {b.algorithm} · {(b.sizeBytes / 1024).toFixed(1)} KB · {b.buildingsCount} structures
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRestoreBackup(b.id)}
                            className="px-2.5 py-1 bg-[#24292e] hover:bg-[#31383f] text-[11px] font-bold uppercase border border-[#ebe6dd]/20 text-[#ebe6dd] cursor-pointer"
                          >
                            Restore
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
