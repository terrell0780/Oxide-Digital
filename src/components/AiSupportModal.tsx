import React, { useEffect, useRef, useState } from 'react';
import {
  SURVIVAL_MECHANICS_TDD,
  UE5_NETWORK_ARCHITECTURE_DOC,
  type GroundingCitation,
  type ServerBooking,
} from '../game/designDocs';

interface AiSupportModalProps {
  username: string;
  onOpenInstructions?: () => void;
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  citations?: GroundingCitation[];
  booking?: ServerBooking;
}

export const AiSupportModal: React.FC<AiSupportModalProps> = ({
  username,
  onOpenInstructions,
  onClose,
}) => {
  const [tab, setTab] = useState<'chat' | 'ue5-arch' | 'survival-tdd'>('chat');
  const [sessionId] = useState(() => `sess-${Date.now().toString(36)}`);
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [bookings, setBookings] = useState<ServerBooking[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      text: `Hello ${username}. I am the OXIDE Gemini Tactical & Booking Agent. Ask me to verify current events or patch news via live Google Search, or start a multi-step server/tournament slot reservation (I remember details across your entire conversation).`,
    },
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch('/api/ai/bookings')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.bookings)) setBookings(d.bookings);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || sending) return;

    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          message: trimmed,
          useSearchGrounding,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'error',
            text: data.error || 'Failed to contact Gemini service.',
          },
        ]);
      } else {
        if (Array.isArray(data.bookings)) {
          setBookings(data.bookings);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.reply,
            citations: data.citations,
            booking: data.bookingCreated,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'error',
          text: 'Network error reaching AI backend.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleResetChat = async () => {
    await fetch('/api/ai/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    }).catch(() => {});
    setMessages([
      {
        id: `reset-${Date.now()}`,
        role: 'assistant',
        text: 'Conversation memory cleared. Ready for live Google Search fact-checking or a new multi-step shard reservation.',
      },
    ]);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 sm:p-6">
      <div
        role="dialog"
        aria-label="Gemini Intel, Support Booking and Architecture Docs"
        className="w-full max-w-5xl bg-[#111315] border border-[#ebe6dd]/20 shadow-2xl flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#ebe6dd]/15 bg-[#0c0e10]">
          <div>
            <h2 className="text-base font-black uppercase tracking-widest text-[#ebe6dd]">
              Gemini Live Intel, Bookings &amp; Engineering Docs
            </h2>
            <p className="text-xs text-[#989389]">
              Google Search Grounded Fact-Checking · Context-Aware Multi-Step Bookings · UE5 Network &amp; Survival TDD
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onOpenInstructions && (
              <button
                type="button"
                onClick={onOpenInstructions}
                className="px-3 py-1.5 bg-[#1b242c] hover:bg-[#25323d] text-xs font-bold uppercase tracking-wider text-[#4ad4ff] border border-[#4ad4ff]/35 cursor-pointer"
              >
                Custom Instructions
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

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-[#ebe6dd]/10 bg-[#14171a]">
          {[
            { id: 'chat', label: 'Gemini Support & Live Search Agent' },
            { id: 'ue5-arch', label: 'UE5 Dedicated Server Architecture' },
            { id: 'survival-tdd', label: 'Core Survival Mechanics TDD' },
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

        {/* Content */}
        {tab === 'chat' && (
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 min-h-0 overflow-y-auto lg:overflow-hidden">
            {/* Chat Column */}
            <div className="lg:col-span-2 flex flex-col min-h-[300px] lg:min-h-0 border-b lg:border-b-0 lg:border-r border-[#ebe6dd]/15">
              {/* Grounding Toggle & Quick Starters */}
              <div className="px-4 py-2.5 bg-[#15181c] border-b border-[#ebe6dd]/10 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs text-[#ebe6dd] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useSearchGrounding}
                    onChange={(e) => setUseSearchGrounding(e.target.checked)}
                    className="accent-[#cd412b]"
                  />
                  <span className="font-bold uppercase tracking-wider text-[11px]">
                    Google Search Grounding (Real-Time Web)
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleResetChat}
                  className="px-2.5 py-1 bg-[#20252b] hover:bg-[#2b3139] text-[11px] font-bold uppercase border border-[#ebe6dd]/15 text-[#989389] hover:text-[#ebe6dd] cursor-pointer"
                >
                  Clear Memory
                </button>
              </div>

              {/* Message Feed */}
              <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto oxide-scroll p-4 space-y-3 bg-[#111315]"
              >
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`p-3 border text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'ml-8 bg-[#1e262e] border-[#4ad4ff]/30 text-[#ebe6dd]'
                        : m.role === 'error'
                        ? 'bg-[#2d1715] border-[#cd412b] text-[#ffb2a6]'
                        : 'mr-8 bg-[#181c20] border-[#ebe6dd]/15 text-[#ebe6dd]'
                    }`}
                  >
                    <div className="text-[10px] font-black uppercase tracking-wider text-[#989389] mb-1">
                      {m.role === 'user'
                        ? username
                        : m.role === 'error'
                        ? 'System Notice'
                        : 'OXIDE Gemini Agent'}
                    </div>
                    <div className="whitespace-pre-wrap">{m.text}</div>

                    {m.booking && (
                      <div className="mt-2.5 p-2.5 bg-[#1a2920] border border-[#6b8e4e]/50 text-[11px] text-[#c5e8a8]">
                        <strong>Booking Confirmed ({m.booking.id}):</strong> {m.booking.serverName} ·{' '}
                        {m.booking.platform} · Squad of {m.booking.squadSize} @ {m.booking.slotTime}
                      </div>
                    )}

                    {m.citations && m.citations.length > 0 && (
                      <div className="mt-2.5 pt-2 border-t border-[#ebe6dd]/10">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#d98a2b] mb-1">
                          Verified Google Search Sources
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.citations.slice(0, 6).map((c, idx) => (
                            <a
                              key={`${c.uri}-${idx}`}
                              href={c.uri}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2 py-0.5 bg-[#121417] hover:bg-[#22272d] border border-[#4ad4ff]/30 text-[11px] text-[#86c6f4] truncate max-w-[240px]"
                            >
                              {c.title}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div className="mr-8 p-3 bg-[#181c20] border border-[#ebe6dd]/15 text-xs text-[#989389]">
                    Querying Gemini &amp; Google Search grounding...
                  </div>
                )}
              </div>

              {/* Quick Prompts + Input Bar */}
              <div className="p-3 bg-[#14171a] border-t border-[#ebe6dd]/15 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      sendMessage('What are the latest Rust survival or Unreal Engine 5 gaming news updates today?')
                    }
                    className="px-2.5 py-1 bg-[#1b2025] hover:bg-[#252c33] border border-[#ebe6dd]/15 text-[11px] text-[#ebe6dd] cursor-pointer"
                  >
                    Latest Gaming News (Search)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      sendMessage('I want to book a 4-player squad slot on Ranked Arena #1 for tomorrow at 19:00 UTC.')
                    }
                    className="px-2.5 py-1 bg-[#1b2025] hover:bg-[#252c33] border border-[#ebe6dd]/15 text-[11px] text-[#ebe6dd] cursor-pointer"
                  >
                    Start Squad Booking
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                  }}
                  className="flex gap-2"
                >
                  <label htmlFor="gemini-chat-input" className="sr-only">
                    Ask Gemini Agent
                  </label>
                  <input
                    id="gemini-chat-input"
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask about current events, fact-check, or book a tournament slot..."
                    className="flex-1 px-3 py-2 bg-[#0e1012] border border-[#ebe6dd]/20 text-xs text-[#ebe6dd] focus:outline-none focus:border-[#cd412b]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="px-4 py-2 bg-[#cd412b] hover:bg-[#e04b33] disabled:opacity-45 text-xs font-extrabold uppercase tracking-wider text-[#ebe6dd] border border-[#e6543c] cursor-pointer"
                  >
                    Send
                  </button>
                </form>
              </div>
            </div>

            {/* Active Reservations Sidebar */}
            <div className="p-4 bg-[#14171a] overflow-y-auto oxide-scroll space-y-3">
              <div>
                <h3 className="text-xs font-black uppercase tracking-widest text-[#d98a2b]">
                  Confirmed Shard Reservations
                </h3>
                <p className="text-[11px] text-[#989389] mt-0.5">
                  Created through multi-step Gemini support bookings.
                </p>
              </div>

              <div className="space-y-2">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-2.5 bg-[#181c20] border border-[#ebe6dd]/15 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#ebe6dd]">{b.playerName}</span>
                      <span className="text-[10px] font-bold uppercase text-[#6b8e4e]">{b.id}</span>
                    </div>
                    <div className="text-[11px] text-[#989389]">{b.serverName}</div>
                    <div className="text-[11px] text-[#4ad4ff] tabular-nums">
                      {b.platform} · {b.squadSize} Players · {b.slotTime}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'ue5-arch' && (
          <div className="p-5 overflow-y-auto oxide-scroll space-y-4 flex-1">
            <div>
              <h3 className="text-lg font-black uppercase tracking-wider text-[#ebe6dd]">
                {UE5_NETWORK_ARCHITECTURE_DOC.title}
              </h3>
              <p className="text-xs text-[#d98a2b] font-semibold">
                {UE5_NETWORK_ARCHITECTURE_DOC.subtitle}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {UE5_NETWORK_ARCHITECTURE_DOC.sections.map((sec) => (
                <div
                  key={sec.heading}
                  className="p-4 bg-[#181c20] border border-[#ebe6dd]/15 space-y-2.5"
                >
                  <h4 className="text-sm font-bold text-[#ebe6dd]">{sec.heading}</h4>
                  <p className="text-xs text-[#989389] leading-relaxed">{sec.summary}</p>
                  <ul className="space-y-1.5 text-xs text-[#ebe6dd]/90 list-disc pl-4">
                    {sec.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'survival-tdd' && (
          <div className="p-5 overflow-y-auto oxide-scroll space-y-4 flex-1">
            <div>
              <h3 className="text-lg font-black uppercase tracking-wider text-[#ebe6dd]">
                {SURVIVAL_MECHANICS_TDD.title}
              </h3>
              <p className="text-xs text-[#d98a2b] font-semibold">
                {SURVIVAL_MECHANICS_TDD.subtitle}
              </p>
            </div>

            <div className="p-4 bg-[#0d0f11] border border-[#ebe6dd]/15">
              <div className="text-[11px] uppercase font-bold tracking-wider text-[#989389] mb-2">
                Core Data Structures (Inventory, Recipes, Vital Attributes)
              </div>
              <pre className="text-[11px] text-[#a8cc8c] overflow-x-auto leading-relaxed font-mono">
                {SURVIVAL_MECHANICS_TDD.dataStructures}
              </pre>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {SURVIVAL_MECHANICS_TDD.attributeRules.map((rule) => (
                <div
                  key={rule.attribute}
                  className="p-3.5 bg-[#181c20] border border-[#ebe6dd]/15 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-[#ebe6dd]">{rule.attribute}</span>
                    <span className="text-[11px] font-bold text-[#4ad4ff] tabular-nums">
                      {rule.range}
                    </span>
                  </div>
                  <p className="text-xs text-[#989389]">
                    <strong className="text-[#ebe6dd]">Decay:</strong> {rule.decayFormula}
                  </p>
                  <p className="text-xs text-[#989389]">
                    <strong className="text-[#6b8e4e]">Recovery:</strong> {rule.recovery}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
