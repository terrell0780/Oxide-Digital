import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  STORE_ITEMS,
  WHEEL_COLORS,
  WHEEL_SECTORS,
  calculateWheelPayout,
  canBuyStoreItem,
  createShuffledDeck,
  resolveWheelSector,
  scoreBlackjackHand,
  stepWheelPhysics,
  type PlayingCard,
  type StoreItem,
  type WheelMultiplier,
} from '../game/casinoStore';
import type { ResourceBag, UserProfile } from '../game/types';

interface CasinoStoreModalProps {
  resources: ResourceBag;
  profile: UserProfile;
  onAdjustScrap: (delta: number) => void;
  onBuyStoreItem: (item: StoreItem) => boolean;
  onRecordCasinoStats: (arcadeScore: number, scrapNetDelta: number) => void;
  onClose: () => void;
}

interface FallingEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  kind: 'scrap' | 'barrel' | 'hazard';
  rot: number;
  vRot: number;
}

export const CasinoStoreModal: React.FC<CasinoStoreModalProps> = ({
  resources,
  profile,
  onAdjustScrap,
  onBuyStoreItem,
  onRecordCasinoStats,
  onClose,
}) => {
  const [tab, setTab] = useState<'wheel' | 'arcade' | 'store'>('wheel');
  const [storeCategory, setStoreCategory] = useState<'All' | StoreItem['category']>('All');
  const [statusBanner, setStatusBanner] = useState<string>('');

  // --- Bandit Big Wheel State ---
  const wheelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelAngleRef = useRef(0);
  const wheelVelRef = useRef(0);
  const wheelSpinningRef = useRef(false);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [bets, setBets] = useState<Partial<Record<WheelMultiplier, number>>>({ 1: 5 });
  const [lastSpinResult, setLastSpinResult] = useState<string>('Place Scrap bets and spin the Bandit Wheel.');

  // --- Scrap Blackjack State ---
  const [bjWager, setBjWager] = useState(10);
  const [bjDeck, setBjDeck] = useState<PlayingCard[]>([]);
  const [bjPlayer, setBjPlayer] = useState<PlayingCard[]>([]);
  const [bjDealer, setBjDealer] = useState<PlayingCard[]>([]);
  const [bjPhase, setBjPhase] = useState<'bet' | 'player' | 'done'>('bet');
  const [bjMessage, setBjMessage] = useState('Deal a hand to wager Scrap at 21.');

  // --- 2D Arcade Game ("Scrap Barrel Dash") State ---
  const arcadeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [arcadePhase, setArcadePhase] = useState<'start' | 'playing' | 'gameover'>('start');
  const arcadePhaseRef = useRef(arcadePhase);
  arcadePhaseRef.current = arcadePhase;
  const [arcadeScore, setArcadeScore] = useState(0);
  const [arcadeScrapEarned, setArcadeScrapEarned] = useState(0);
  const [localBestScore, setLocalBestScore] = useState(profile.arcadeHighScore ?? 0);

  const arcadeStateRef = useRef({
    px: 240,
    py: 248,
    pvx: 0,
    pvy: 0,
    grounded: true,
    score: 0,
    scrapGiven: 0,
    spawnTimer: 0,
    elapsed: 0,
    keys: new Set<string>(),
    entities: [] as FallingEntity[],
  });

  useEffect(() => {
    setLocalBestScore((prev) => Math.max(prev, profile.arcadeHighScore ?? 0));
  }, [profile.arcadeHighScore]);

  // Draw Big Wheel on Canvas
  const drawWheel = useCallback((angle: number) => {
    const canvas = wheelCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(cx, cy) - 18;
    const count = WHEEL_SECTORS.length;
    const step = (Math.PI * 2) / count;

    ctx.clearRect(0, 0, w, h);

    // Outer metallic rim
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
    ctx.fillStyle = '#24292e';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#585f66';
    ctx.stroke();

    // Sectors
    for (let i = 0; i < count; i++) {
      const start = -Math.PI / 2 + angle + i * step;
      const end = start + step;
      const mult = WHEEL_SECTORS[i];

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = WHEEL_COLORS[mult];
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = '#111315';
      ctx.stroke();

      // Label
      const mid = (start + end) / 2;
      ctx.save();
      ctx.translate(cx + Math.cos(mid) * (radius * 0.74), cy + Math.sin(mid) * (radius * 0.74));
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillStyle = '#111315';
      ctx.font = 'bold 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${mult}`, 0, 0);
      ctx.restore();

      // Peg rivet on sector divider
      ctx.beginPath();
      ctx.arc(
        cx + Math.cos(start) * (radius - 4),
        cy + Math.sin(start) * (radius - 4),
        2.5,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = '#ebe6dd';
      ctx.fill();
    }

    // Hub
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#14171a';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d98a2b';
    ctx.stroke();

    ctx.fillStyle = '#ebe6dd';
    ctx.font = '900 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('OXIDE', cx, cy);

    // Top Pointer Flapper (deflects slightly with sector pegs while spinning)
    const sectorMod = (((angle % step) + step) % step) / step;
    const flapTilt = wheelSpinningRef.current ? Math.sin(sectorMod * Math.PI * 2) * 0.18 : 0;
    ctx.save();
    ctx.translate(cx, cy - radius - 10);
    ctx.rotate(flapTilt);
    ctx.beginPath();
    ctx.moveTo(-8, -4);
    ctx.lineTo(8, -4);
    ctx.lineTo(0, 18);
    ctx.closePath();
    ctx.fillStyle = '#cd412b';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ebe6dd';
    ctx.stroke();
    ctx.restore();
  }, []);

  useEffect(() => {
    if (tab === 'wheel') {
      drawWheel(wheelAngleRef.current);
    }
  }, [tab, drawWheel]);

  // Wheel Physics Loop
  useEffect(() => {
    if (!wheelSpinning) return;
    let rafId = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const next = stepWheelPhysics(wheelAngleRef.current, wheelVelRef.current, dt);
      wheelAngleRef.current = next.angle;
      wheelVelRef.current = next.velocity;
      drawWheel(next.angle);

      if (next.stopped) {
        wheelSpinningRef.current = false;
        setWheelSpinning(false);
        const landed = resolveWheelSector(next.angle);
        const payout = calculateWheelPayout(bets, landed.multiplier);
        if (payout.totalReturn > 0) {
          onAdjustScrap(payout.totalReturn);
        }
        onRecordCasinoStats(0, payout.netProfit);
        setLastSpinResult(
          payout.totalReturn > 0
            ? `Landed on ${landed.multiplier}x! Won +${payout.totalReturn} Scrap (Net +${payout.netProfit}).`
            : `Landed on ${landed.multiplier}x. Better luck next spin.`
        );
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [wheelSpinning, bets, drawWheel, onAdjustScrap, onRecordCasinoStats]);

  const totalWagered = Object.values(bets).reduce((sum, n) => sum + (n ?? 0), 0);

  const handleAddBet = (mult: WheelMultiplier, delta: number) => {
    if (wheelSpinning) return;
    setBets((prev) => {
      const current = prev[mult] ?? 0;
      const nextVal = Math.max(0, current + delta);
      const nextTotal = totalWagered - current + nextVal;
      if (nextTotal > resources.scrap) return prev;
      return { ...prev, [mult]: nextVal };
    });
  };

  const handleSpinWheel = () => {
    if (wheelSpinning || totalWagered <= 0 || totalWagered > resources.scrap) {
      setLastSpinResult('Place at least 1 Scrap within your balance to spin.');
      return;
    }
    onAdjustScrap(-totalWagered);
    wheelVelRef.current = 12 + Math.random() * 6.5;
    wheelSpinningRef.current = true;
    setWheelSpinning(true);
    setLastSpinResult('Wheel spinning...');
  };

  // --- Blackjack Handlers ---
  const handleDealBlackjack = () => {
    if (bjWager > resources.scrap || bjWager <= 0) {
      setBjMessage('Insufficient Scrap for this wager.');
      return;
    }
    onAdjustScrap(-bjWager);
    const deck = createShuffledDeck();
    const pHand = [deck.pop()!, deck.pop()!];
    const dHand = [deck.pop()!, deck.pop()!];
    setBjDeck(deck);
    setBjPlayer(pHand);
    setBjDealer(dHand);

    const pScore = scoreBlackjackHand(pHand);
    if (pScore === 21) {
      const payout = Math.round(bjWager * 2.5);
      onAdjustScrap(payout);
      onRecordCasinoStats(0, payout - bjWager);
      setBjPhase('done');
      setBjMessage(`BLACKJACK 21! Won +${payout} Scrap!`);
    } else {
      setBjPhase('player');
      setBjMessage(`Your total: ${pScore}. Hit or Stand?`);
    }
  };

  const handleBjHit = () => {
    if (bjPhase !== 'player') return;
    const deck = [...bjDeck];
    const card = deck.pop()!;
    const nextHand = [...bjPlayer, card];
    const score = scoreBlackjackHand(nextHand);
    setBjDeck(deck);
    setBjPlayer(nextHand);
    if (score > 21) {
      onRecordCasinoStats(0, -bjWager);
      setBjPhase('done');
      setBjMessage(`Bust at ${score}! House collects ${bjWager} Scrap.`);
    } else {
      setBjMessage(`Your total: ${score}. Hit or Stand?`);
    }
  };

  const handleBjStand = () => {
    if (bjPhase !== 'player') return;
    const deck = [...bjDeck];
    const dHand = [...bjDealer];
    while (scoreBlackjackHand(dHand) < 17 && deck.length > 0) {
      dHand.push(deck.pop()!);
    }
    setBjDealer(dHand);
    const pScore = scoreBlackjackHand(bjPlayer);
    const dScore = scoreBlackjackHand(dHand);
    setBjPhase('done');

    if (dScore > 21 || pScore > dScore) {
      const win = bjWager * 2;
      onAdjustScrap(win);
      onRecordCasinoStats(0, bjWager);
      setBjMessage(`You win (${pScore} vs ${dScore})! +${win} Scrap returned.`);
    } else if (pScore === dScore) {
      onAdjustScrap(bjWager);
      setBjMessage(`Push (${pScore} vs ${dScore}). Wager refunded.`);
    } else {
      onRecordCasinoStats(0, -bjWager);
      setBjMessage(`Dealer wins (${dScore} vs ${pScore}).`);
    }
  };

  // --- 2D Arcade Game ("Scrap Barrel Dash") Loop & Controls ---
  const startArcadeRun = useCallback(() => {
    const st = arcadeStateRef.current;
    st.px = 240;
    st.py = 248;
    st.pvx = 0;
    st.pvy = 0;
    st.grounded = true;
    st.score = 0;
    st.scrapGiven = 0;
    st.spawnTimer = 0.25;
    st.elapsed = 0;
    st.entities = [];
    setArcadeScore(0);
    setArcadeScrapEarned(0);
    setArcadePhase('playing');
  }, []);

  const triggerArcadeJump = useCallback(() => {
    const st = arcadeStateRef.current;
    if (arcadePhaseRef.current !== 'playing') return;
    if (st.grounded) {
      st.pvy = -370;
      st.grounded = false;
    }
  }, []);

  useEffect(() => {
    if (tab !== 'arcade') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (arcadePhaseRef.current === 'playing') {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space', 'KeyA', 'KeyD', 'KeyW'].includes(e.code)) {
          e.preventDefault();
        }
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
          triggerArcadeJump();
        }
      }
      arcadeStateRef.current.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      arcadeStateRef.current.keys.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [tab, triggerArcadeJump]);

  useEffect(() => {
    if (tab !== 'arcade') return;
    const canvas = arcadeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let last = performance.now();
    const FLOOR_Y = 250;
    const W = canvas.width;
    const H = canvas.height;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = arcadeStateRef.current;

      // Update physics if playing
      if (arcadePhaseRef.current === 'playing') {
        st.elapsed += dt;
        const moveLeft = st.keys.has('ArrowLeft') || st.keys.has('KeyA');
        const moveRight = st.keys.has('ArrowRight') || st.keys.has('KeyD');
        const accel = 1400;
        if (moveLeft) st.pvx -= accel * dt;
        if (moveRight) st.pvx += accel * dt;
        st.pvx *= Math.pow(0.004, dt);
        st.pvx = Math.max(-290, Math.min(290, st.pvx));

        // Gravity & Floor Collision
        st.pvy += 980 * dt;
        st.px += st.pvx * dt;
        st.py += st.pvy * dt;

        if (st.px < 20) {
          st.px = 20;
          st.pvx = 0;
        } else if (st.px > W - 20) {
          st.px = W - 20;
          st.pvx = 0;
        }
        if (st.py >= FLOOR_Y) {
          st.py = FLOOR_Y;
          st.pvy = 0;
          st.grounded = true;
        }

        // Spawn falling scrap, barrels, and rad hazards
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          const speedScale = 1 + Math.min(1.4, st.elapsed * 0.03);
          const roll = Math.random();
          const kind: FallingEntity['kind'] =
            roll < 0.48 ? 'scrap' : roll < 0.72 ? 'barrel' : 'hazard';
          st.entities.push({
            x: 24 + Math.random() * (W - 48),
            y: -22,
            vx: (Math.random() - 0.5) * 65,
            vy: (125 + Math.random() * 90) * speedScale,
            radius: kind === 'hazard' ? 14 : kind === 'barrel' ? 15 : 11,
            kind,
            rot: 0,
            vRot: (Math.random() - 0.5) * 4,
          });
          st.spawnTimer = Math.max(0.28, 0.72 - st.elapsed * 0.012);
        }

        // Step falling entities & check collisions
        for (let i = st.entities.length - 1; i >= 0; i--) {
          const ent = st.entities[i];
          ent.vy += 120 * dt;
          ent.x += ent.vx * dt;
          ent.y += ent.vy * dt;
          ent.rot += ent.vRot * dt;

          if (ent.x < ent.radius || ent.x > W - ent.radius) ent.vx *= -0.9;

          const dist = Math.hypot(ent.x - st.px, ent.y - (st.py - 14));
          if (dist < ent.radius + 16) {
            if (ent.kind === 'hazard') {
              // Game over!
              const finalScore = st.score;
              setLocalBestScore((prev) => Math.max(prev, finalScore));
              onRecordCasinoStats(finalScore, 0);
              setArcadePhase('gameover');
              break;
            } else {
              const pts = ent.kind === 'barrel' ? 40 : 20;
              st.score += pts;
              setArcadeScore(st.score);
              const totalBonusScrap = Math.floor(st.score / 80);
              if (totalBonusScrap > st.scrapGiven) {
                const delta = totalBonusScrap - st.scrapGiven;
                st.scrapGiven = totalBonusScrap;
                setArcadeScrapEarned(totalBonusScrap);
                onAdjustScrap(delta);
              }
              st.entities.splice(i, 1);
              continue;
            }
          }

          if (ent.y > H + 30) {
            st.entities.splice(i, 1);
          }
        }
      }

      // Render 2D Bandit Camp Arcade Scene
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#101418');
      grad.addColorStop(1, '#1d2228');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Background steel girders
      ctx.strokeStyle = 'rgba(235, 230, 221, 0.06)';
      ctx.lineWidth = 2;
      for (let gx = 40; gx < W; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, FLOOR_Y);
        ctx.stroke();
      }

      // Ground deck
      ctx.fillStyle = '#2b3036';
      ctx.fillRect(0, FLOOR_Y + 14, W, H - FLOOR_Y);
      ctx.fillStyle = '#cd412b';
      ctx.fillRect(0, FLOOR_Y + 14, W, 3);

      // Entities
      for (const ent of st.entities) {
        ctx.save();
        ctx.translate(ent.x, ent.y);
        ctx.rotate(ent.rot);
        if (ent.kind === 'scrap') {
          ctx.fillStyle = '#d98a2b';
          ctx.strokeStyle = '#ebe6dd';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, ent.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#111315';
          ctx.font = 'bold 10px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('S', 0, 0);
        } else if (ent.kind === 'barrel') {
          ctx.fillStyle = '#3b6a94';
          ctx.strokeStyle = '#ebe6dd';
          ctx.lineWidth = 1.4;
          ctx.fillRect(-11, -14, 22, 28);
          ctx.strokeRect(-11, -14, 22, 28);
          ctx.fillStyle = '#d98a2b';
          ctx.fillRect(-11, -3, 22, 6);
        } else {
          // Red radiation mine hazard
          ctx.fillStyle = '#cd412b';
          ctx.beginPath();
          ctx.arc(0, 0, ent.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffaea1';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#111315';
          ctx.font = '900 12px Inter, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('!', 0, 1);
        }
        ctx.restore();
      }

      // Player Survivor Sprite (2D composite character)
      ctx.save();
      ctx.translate(st.px, st.py);
      ctx.fillStyle = '#485242';
      ctx.fillRect(-11, -18, 22, 26);
      ctx.fillStyle = '#cd412b';
      ctx.fillRect(-11, -10, 22, 6);
      ctx.fillStyle = '#d7b497';
      ctx.beginPath();
      ctx.arc(0, -25, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#202428';
      ctx.fillRect(-10, -32, 20, 6);
      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [tab, onAdjustScrap, onRecordCasinoStats]);

  const filteredStore =
    storeCategory === 'All'
      ? STORE_ITEMS
      : STORE_ITEMS.filter((i) => i.category === storeCategory);

  const handlePurchase = (item: StoreItem) => {
    const ok = onBuyStoreItem(item);
    if (ok) {
      setStatusBanner(`Purchased ${item.name} for ${item.priceScrap} Scrap — equipped to survivor!`);
    } else {
      setStatusBanner(`Need ${item.priceScrap} Scrap to buy ${item.name}.`);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div
        role="dialog"
        aria-label="Bandit Camp Casino and In-Game Store"
        className="w-full max-w-5xl bg-[#111315] border border-[#ebe6dd]/20 shadow-2xl flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#ebe6dd]/15 bg-[#0c0e10]">
          <div>
            <h2 className="text-base font-black uppercase tracking-widest text-[#ebe6dd]">
              Bandit Camp — Rust Casino, 2D Arcade &amp; Armory Store
            </h2>
            <p className="text-xs text-[#989389]">
              Live Scrap Balance:{' '}
              <strong className="text-[#4ad4ff] tabular-nums" data-testid="casino-scrap-balance">
                {resources.scrap} SCRAP
              </strong>{' '}
              · 2D Best Score:{' '}
              <strong className="text-[#d98a2b] tabular-nums">{localBestScore}</strong>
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b border-[#ebe6dd]/10 bg-[#14171a]">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'wheel', label: 'Rust Casino (Wheel & 21)' },
              { id: 'arcade', label: '2D Arcade: Scrap Dash' },
              { id: 'store', label: 'In-Game Armory Store' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#cd412b] border-[#e6543c] text-[#ebe6dd]'
                    : 'bg-[#1b1f24] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          {statusBanner && (
            <span className="text-xs font-semibold text-[#6b8e4e]">{statusBanner}</span>
          )}
        </div>

        {/* Tab 1: Rust Casino (Big Wheel + Blackjack) */}
        {tab === 'wheel' && (
          <div className="p-5 overflow-y-auto oxide-scroll grid grid-cols-1 lg:grid-cols-2 gap-5 flex-1">
            {/* Big Wheel Physics Card */}
            <div className="p-4 bg-[#16191d] border border-[#ebe6dd]/15 flex flex-col items-center gap-4">
              <div className="w-full flex items-center justify-between">
                <h3 className="text-sm font-black uppercase tracking-wider text-[#d98a2b]">
                  Bandit Camp Big Wheel
                </h3>
                <span className="text-xs text-[#989389] tabular-nums">
                  Total Bet: <strong className="text-[#ebe6dd]">{totalWagered}</strong>
                </span>
              </div>

              <canvas
                ref={wheelCanvasRef}
                width={280}
                height={280}
                data-testid="rust-wheel-canvas"
                className="max-w-full"
              />

              {/* Bet Multipliers */}
              <div className="w-full grid grid-cols-5 gap-1.5">
                {([1, 3, 5, 10, 20] as WheelMultiplier[]).map((mult) => (
                  <div
                    key={mult}
                    className="p-2 bg-[#111315] border border-[#ebe6dd]/15 flex flex-col items-center gap-1"
                  >
                    <span
                      className="text-xs font-black px-2 py-0.5 text-[#111315]"
                      style={{ backgroundColor: WHEEL_COLORS[mult] }}
                    >
                      {mult}x
                    </span>
                    <span className="text-xs font-bold tabular-nums text-[#ebe6dd]">
                      {bets[mult] ?? 0}
                    </span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={wheelSpinning}
                        onClick={() => handleAddBet(mult, 5)}
                        className="px-1.5 py-0.5 bg-[#24292e] hover:bg-[#333a42] text-[10px] font-bold text-[#ebe6dd] cursor-pointer"
                      >
                        +5
                      </button>
                      <button
                        type="button"
                        disabled={wheelSpinning}
                        onClick={() => handleAddBet(mult, -5)}
                        className="px-1.5 py-0.5 bg-[#1b1f23] hover:bg-[#2a3036] text-[10px] font-bold text-[#989389] cursor-pointer"
                      >
                        -5
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="w-full flex gap-2">
                <button
                  type="button"
                  disabled={wheelSpinning || totalWagered <= 0}
                  onClick={handleSpinWheel}
                  className="flex-1 py-2.5 bg-[#cd412b] hover:bg-[#e04b33] disabled:opacity-45 text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
                >
                  {wheelSpinning ? 'Spinning...' : 'Spin Big Wheel'}
                </button>
                <button
                  type="button"
                  disabled={wheelSpinning}
                  onClick={() => setBets({})}
                  className="px-4 py-2.5 bg-[#1b1f24] hover:bg-[#252b32] text-xs font-bold uppercase text-[#989389] border border-[#ebe6dd]/15 cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <p className="text-xs text-[#ebe6dd]/90 text-center">{lastSpinResult}</p>
            </div>

            {/* Scrap Blackjack 21 */}
            <div className="p-4 bg-[#16191d] border border-[#ebe6dd]/15 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black uppercase tracking-wider text-[#6b8e4e]">
                    Scrap Blackjack 21
                  </h3>
                  <div className="flex items-center gap-1">
                    {[5, 10, 25].map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={bjPhase === 'player'}
                        onClick={() => setBjWager(w)}
                        className={`px-2 py-1 text-[11px] font-bold border cursor-pointer ${
                          bjWager === w
                            ? 'bg-[#6b8e4e] border-[#a8cc8c] text-[#111315]'
                            : 'bg-[#111315] border-[#ebe6dd]/15 text-[#989389]'
                        }`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dealer Cards */}
                <div className="p-3 bg-[#101412] border border-[#6b8e4e]/30 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider text-[#989389]">
                    Dealer Hand{' '}
                    {bjDealer.length > 0 &&
                      `(${bjPhase === 'player' ? '?' : scoreBlackjackHand(bjDealer)})`}
                  </div>
                  <div className="flex flex-wrap gap-2 min-h-[54px]">
                    {bjDealer.map((c, idx) => {
                      const hidden = bjPhase === 'player' && idx === 1;
                      return (
                        <div
                          key={`d-${idx}`}
                          className="w-11 h-14 bg-[#ebe6dd] text-[#111315] border border-[#111315] flex flex-col items-center justify-center font-black text-xs"
                        >
                          {hidden ? '?' : `${c.rank}${c.suit}`}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Player Cards */}
                <div className="p-3 bg-[#101412] border border-[#4ad4ff]/30 space-y-2">
                  <div className="text-[11px] uppercase tracking-wider text-[#989389]">
                    Your Hand {bjPlayer.length > 0 && `(${scoreBlackjackHand(bjPlayer)})`}
                  </div>
                  <div className="flex flex-wrap gap-2 min-h-[54px]">
                    {bjPlayer.map((c, idx) => (
                      <div
                        key={`p-${idx}`}
                        className="w-11 h-14 bg-[#ebe6dd] text-[#111315] border border-[#111315] flex flex-col items-center justify-center font-black text-xs"
                      >
                        {c.rank}
                        {c.suit}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-[#ebe6dd]">{bjMessage}</p>
                <div className="flex gap-2">
                  {bjPhase !== 'player' ? (
                    <button
                      type="button"
                      onClick={handleDealBlackjack}
                      className="flex-1 py-2.5 bg-[#6b8e4e] hover:bg-[#7da55c] text-xs font-extrabold uppercase tracking-widest text-[#111315] cursor-pointer"
                    >
                      Deal ({bjWager} Scrap)
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleBjHit}
                        className="flex-1 py-2.5 bg-[#d98a2b] hover:bg-[#eb9b38] text-xs font-extrabold uppercase tracking-widest text-[#111315] cursor-pointer"
                      >
                        Hit
                      </button>
                      <button
                        type="button"
                        onClick={handleBjStand}
                        className="flex-1 py-2.5 bg-[#4a8db7] hover:bg-[#5ca3cf] text-xs font-extrabold uppercase tracking-widest text-[#111315] cursor-pointer"
                      >
                        Stand
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: 2D Arcade Game (Playable 2D Game with Start Screen, Physics, Controls, Score) */}
        {tab === 'arcade' && (
          <div className="p-5 overflow-y-auto oxide-scroll flex flex-col items-center gap-4 flex-1">
            <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-4">
                <span className="text-[#989389]">
                  SCORE:{' '}
                  <strong className="text-[#ebe6dd] tabular-nums" data-testid="arcade-score">
                    {arcadeScore}
                  </strong>
                </span>
                <span className="text-[#989389]">
                  HIGH SCORE:{' '}
                  <strong className="text-[#d98a2b] tabular-nums">{localBestScore}</strong>
                </span>
                <span className="text-[#989389]">
                  SCRAP WON:{' '}
                  <strong className="text-[#4ad4ff] tabular-nums">+{arcadeScrapEarned}</strong>
                </span>
              </div>
              <span className="text-[11px] text-[#989389]">
                A/D or Arrows Move · W/Space Jump
              </span>
            </div>

            <div className="relative w-full max-w-xl bg-[#0e1012] border border-[#ebe6dd]/20">
              <canvas
                ref={arcadeCanvasRef}
                width={480}
                height={290}
                data-testid="arcade-2d-canvas"
                className="w-full h-auto block"
              />

              {arcadePhase === 'start' && (
                <div className="absolute inset-0 bg-[#111315]/88 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#d98a2b]">
                    Bandit Camp 2D Arcade
                  </span>
                  <h3 className="text-2xl font-black uppercase tracking-wider text-[#ebe6dd]">
                    Scrap Barrel Dash
                  </h3>
                  <p className="text-xs text-[#989389] max-w-sm">
                    Catch falling Scrap &amp; Blue Barrels to earn real Scrap for your 3D survivor. Dodge red radiation hazards!
                  </p>
                  <button
                    type="button"
                    onClick={startArcadeRun}
                    className="mt-1 px-6 py-2.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
                  >
                    Start 2D Game
                  </button>
                </div>
              )}

              {arcadePhase === 'gameover' && (
                <div className="absolute inset-0 bg-[#111315]/90 flex flex-col items-center justify-center p-6 text-center gap-3">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#cd412b]">
                    Radiation Hit
                  </span>
                  <h3 className="text-xl font-black uppercase tracking-wider text-[#ebe6dd]">
                    Run Complete — {arcadeScore} PTS
                  </h3>
                  <p className="text-xs text-[#4ad4ff]">
                    Earned +{arcadeScrapEarned} Scrap · Best Score: {localBestScore}
                  </p>
                  <button
                    type="button"
                    onClick={startArcadeRun}
                    className="px-6 py-2.5 bg-[#cd412b] hover:bg-[#e04b33] text-xs font-extrabold uppercase tracking-widest text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
                  >
                    Play Again
                  </button>
                </div>
              )}
            </div>

            {/* Responsive Touch/Pointer Arcade Controls */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onMouseDown={() => arcadeStateRef.current.keys.add('ArrowLeft')}
                onMouseUp={() => arcadeStateRef.current.keys.delete('ArrowLeft')}
                onMouseLeave={() => arcadeStateRef.current.keys.delete('ArrowLeft')}
                onTouchStart={() => arcadeStateRef.current.keys.add('ArrowLeft')}
                onTouchEnd={() => arcadeStateRef.current.keys.delete('ArrowLeft')}
                className="px-5 py-2 bg-[#1b1f24] hover:bg-[#262c33] border border-[#ebe6dd]/20 text-xs font-bold uppercase text-[#ebe6dd] cursor-pointer"
              >
                Left
              </button>
              <button
                type="button"
                onClick={triggerArcadeJump}
                className="px-6 py-2 bg-[#d98a2b] hover:bg-[#eb9b38] text-xs font-extrabold uppercase text-[#111315] cursor-pointer"
              >
                Jump
              </button>
              <button
                type="button"
                onMouseDown={() => arcadeStateRef.current.keys.add('ArrowRight')}
                onMouseUp={() => arcadeStateRef.current.keys.delete('ArrowRight')}
                onMouseLeave={() => arcadeStateRef.current.keys.delete('ArrowRight')}
                onTouchStart={() => arcadeStateRef.current.keys.add('ArrowRight')}
                onTouchEnd={() => arcadeStateRef.current.keys.delete('ArrowRight')}
                className="px-5 py-2 bg-[#1b1f24] hover:bg-[#262c33] border border-[#ebe6dd]/20 text-xs font-bold uppercase text-[#ebe6dd] cursor-pointer"
              >
                Right
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: In-Game Store */}
        {tab === 'store' && (
          <div className="p-5 overflow-y-auto oxide-scroll space-y-4 flex-1">
            <div className="flex flex-wrap gap-1.5">
              {(['All', 'Weapons', 'Tools', 'Supply Drop', 'Medical'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setStoreCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider border cursor-pointer ${
                    storeCategory === cat
                      ? 'bg-[#d98a2b] border-[#eb9b38] text-[#111315]'
                      : 'bg-[#1b1f24] border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredStore.map((item) => {
                const affordable = canBuyStoreItem(resources.scrap, item);
                return (
                  <div
                    key={item.id}
                    className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-[#ebe6dd]">{item.name}</span>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 bg-[#111315] text-[#d98a2b] border border-[#d98a2b]/30">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-[#989389] leading-relaxed">
                        {item.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => handlePurchase(item)}
                      className={`w-full py-2 text-xs font-extrabold uppercase tracking-widest border ${
                        affordable
                          ? 'bg-[#cd412b] hover:bg-[#e04b33] border-[#e6543c] text-[#ebe6dd] cursor-pointer'
                          : 'bg-[#121417] border-[#ebe6dd]/10 text-[#989389]/50 cursor-not-allowed'
                      }`}
                    >
                      {affordable
                        ? `Buy · ${item.priceScrap} Scrap`
                        : `Need ${item.priceScrap} Scrap`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
