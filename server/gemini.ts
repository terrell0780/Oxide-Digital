import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import crypto from 'node:crypto';
import type { EncryptedStore } from './store';
import type { GroundingCitation, ServerBooking } from '../src/game/designDocs';
import { buildInstructionsPromptBlock } from '../src/game/customInstructions';

export interface ChatTurnResponse {
  reply: string;
  citations: GroundingCitation[];
  bookingCreated?: ServerBooking;
  bookings: ServerBooking[];
}

interface StoredChatTurn {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

const sessionHistories = new Map<string, StoredChatTurn[]>();
const bookingsList: ServerBooking[] = [
  {
    id: 'bk-seed-101',
    playerName: 'Survivor_01',
    serverId: 'tourney-arena-1',
    serverName: 'OXIDE Championship | Ranked Arena #1',
    platform: 'PC',
    slotTime: 'Friday 20:00 UTC',
    squadSize: 4,
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
  },
];

const listServersDeclaration: FunctionDeclaration = {
  name: 'listAvailableServers',
  description:
    'List active OXIDE survival dedicated server shards, modes, regions, and player capacity for booking or matchmaking.',
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

const bookServerSlotDeclaration: FunctionDeclaration = {
  name: 'bookServerSlot',
  description:
    'Reserve a dedicated server squad slot or tournament match booking after collecting playerName, serverId, platform, slotTime, and squadSize from the conversation.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      playerName: {
        type: Type.STRING,
        description: 'Survivor handle or team captain name.',
      },
      serverId: {
        type: Type.STRING,
        description: 'Shard ID such as na-west-1, eu-central-1, apac-tokyo-1, or tourney-arena-1.',
      },
      platform: {
        type: Type.STRING,
        description: 'Player platform: Steam PC.',
      },
      slotTime: {
        type: Type.STRING,
        description: 'Requested date and time window for the match or reserved slot.',
      },
      squadSize: {
        type: Type.NUMBER,
        description: 'Number of players in the squad (1 to 8).',
      },
    },
    required: ['playerName', 'serverId', 'platform', 'slotTime', 'squadSize'],
  },
};

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getBookings(): ServerBooking[] {
  return bookingsList;
}

export async function runGeminiSupportChat(
  sessionId: string,
  userMessage: string,
  store: EncryptedStore,
  useSearchGrounding: boolean
): Promise<ChatTurnResponse> {
  const ai = getClient();
  const history = sessionHistories.get(sessionId) ?? [];

  const systemInstruction =
    'You are OXIDE Tactical Support & Live Intel Agent for the OXIDE // Survival multiplayer game. ' +
    'You have two core roles: ' +
    '(1) Current events, gaming news, and fact-checking: use Google Search grounding whenever asked about real-world current events, recent news, patches, or facts, and summarize concisely with clear attribution. ' +
    '(2) Context-aware multi-step booking & player support: remember details across turns in the conversation! ' +
    'When a user wants to book a dedicated server slot or tournament match, guide them step by step to gather: playerName, serverId (na-west-1, eu-central-1, apac-tokyo-1, or tourney-arena-1), platform (Steam PC), slotTime, and squadSize, then call bookServerSlot once you have all details. ' +
    'Never invent bookings without calling bookServerSlot. Keep responses concise, helpful, and structured.' +
    buildInstructionsPromptBlock(store.getCustomInstructions());

  const tools = useSearchGrounding
    ? [{ googleSearch: {} }, { functionDeclarations: [listServersDeclaration, bookServerSlotDeclaration] }]
    : [{ functionDeclarations: [listServersDeclaration, bookServerSlotDeclaration] }];

  const toolConfig = useSearchGrounding ? { includeServerSideToolInvocations: true } : undefined;

  const contents = [
    ...history,
    { role: 'user' as const, parts: [{ text: userMessage }] },
  ];

  const response1 = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction,
      tools,
      ...(toolConfig ? { toolConfig } : {}),
    },
  });

  let finalResponse = response1;
  let bookingCreated: ServerBooking | undefined;

  const prevContent = response1.candidates?.[0]?.content;
  const fnCalls = response1.functionCalls;

  if (fnCalls && fnCalls.length > 0 && prevContent) {
    const fnResponses: Array<{
      functionResponse: { id?: string; name: string; response: Record<string, unknown> };
    }> = [];

    for (const call of fnCalls) {
      if (call.name === 'listAvailableServers') {
        fnResponses.push({
          functionResponse: {
            id: call.id,
            name: 'listAvailableServers',
            response: {
              servers: store.state.servers.map((s) => ({
                id: s.id,
                name: s.name,
                region: s.region,
                mode: s.mode,
                players: `${s.activePlayers}/${s.maxPlayers}`,
                crossPlay: s.crossPlay,
              })),
            },
          },
        });
      } else if (call.name === 'bookServerSlot') {
        const args = (call.args || {}) as Record<string, unknown>;
        const srv =
          store.state.servers.find((s) => s.id === String(args.serverId)) ||
          store.state.servers[0];
        const created: ServerBooking = {
          id: `bk-${crypto.randomUUID().slice(0, 6)}`,
          playerName: String(args.playerName || 'Survivor_01'),
          serverId: srv.id,
          serverName: srv.name,
          platform: String(args.platform || 'PC'),
          slotTime: String(args.slotTime || 'Next Wipe Window'),
          squadSize: Math.max(1, Math.min(8, Number(args.squadSize || 1))),
          createdAt: new Date().toISOString(),
        };
        bookingsList.unshift(created);
        bookingCreated = created;
        fnResponses.push({
          functionResponse: {
            id: call.id,
            name: 'bookServerSlot',
            response: { status: 'confirmed', booking: created },
          },
        });
      }
    }

    finalResponse = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        ...contents,
        prevContent,
        { role: 'user', parts: fnResponses },
      ],
      config: {
        systemInstruction,
        tools,
        ...(toolConfig ? { toolConfig } : {}),
      },
    });
  }

  const replyText = (finalResponse.text ?? '').trim() || 'Request processed.';

  // Save compact text history so multi-turn memory persists cleanly
  const nextHistory: StoredChatTurn[] = (
    [
      ...history,
      { role: 'user' as const, parts: [{ text: userMessage }] },
      { role: 'model' as const, parts: [{ text: replyText }] },
    ] satisfies StoredChatTurn[]
  ).slice(-20);
  sessionHistories.set(sessionId, nextHistory);

  // Extract Google Search grounding citations if present
  const citations: GroundingCitation[] = [];
  const chunks = finalResponse.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (Array.isArray(chunks)) {
    for (const chunk of chunks) {
      const web = (chunk as { web?: { uri?: string; title?: string } }).web;
      if (web?.uri) {
        citations.push({
          title: web.title || web.uri,
          uri: web.uri,
        });
      }
    }
  }

  return {
    reply: replyText,
    citations,
    bookingCreated,
    bookings: bookingsList,
  };
}

export function clearChatSession(sessionId: string) {
  sessionHistories.delete(sessionId);
}
