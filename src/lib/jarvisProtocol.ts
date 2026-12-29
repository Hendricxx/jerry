export type JarvisState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'awaiting_approval'
  | 'executing'
  | 'speaking'
  | 'error';

export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting' | 'offline';

export type PlanIntent = 'chat' | 'question' | 'action' | 'screen_help';

export type RiskLevel = 'low' | 'medium' | 'high';

export type ApprovalRiskLevel = 'medium' | 'high';

export type ToolResultStatus = 'ok' | 'cancelled' | 'error';

export interface PlanStep {
  tool: string;
  target: string;
  description: string;
  args?: Record<string, unknown>;
}

export interface BrainPlan {
  intent: PlanIntent;
  spoken_reply: string;
  risk_level: RiskLevel;
  needs_approval: boolean;
  steps: PlanStep[];
}

export interface ApprovalRequest {
  request_id: string;
  risk_level: ApprovalRiskLevel;
  step: PlanStep;
  expires_at: number; // Epoch ms for 60s fail-closed countdown
}

export interface ToolResult {
  tool: string;
  status: ToolResultStatus;
  output: string;
  ts: string;
}

export interface TranscriptItem {
  role: 'user' | 'assistant';
  text: string;
  ts: string;
}

export interface McpServerStatus {
  name: string;
  risk: string;
  tools: number;
}

export interface BackendHealth {
  ears_ready: boolean;
  voice_ready: boolean;
}

export type JarvisClientMessage =
  | { type: 'user_command'; text: string; include_screen: boolean; ts: string }
  | { type: 'approval_response'; request_id: string; approved: boolean; ts: string }
  | { type: 'toggle_mic'; enabled: boolean; ts: string }
  | { type: 'cancel_turn'; ts: string };

export type JarvisServerMessage =
  | { type: 'state'; state: JarvisState; detail: string; ts: string }
  | { type: 'transcript'; role: 'user' | 'assistant'; text: string; ts: string }
  | { type: 'plan'; plan: BrainPlan | null; ts: string }
  | {
      type: 'approval_request';
      request_id: string;
      risk_level: ApprovalRiskLevel;
      step: PlanStep;
      ts: string;
    }
  | { type: 'tool_result'; tool: string; status: ToolResultStatus; output: string; ts: string }
  | { type: 'mcp_status'; connected: McpServerStatus[]; builtin_count: number; ts: string }
  | { type: 'error'; message: string; ts: string };

export const DEFAULT_WS_URL = 'ws://127.0.0.1:8000/ws';
export const APPROVAL_TIMEOUT_MS = 60_000;
export const MAX_RECONNECT_DELAY_MS = 10_000;

export const VALID_JARVIS_STATES = new Set<JarvisState>([
  'idle',
  'listening',
  'thinking',
  'awaiting_approval',
  'executing',
  'speaking',
  'error',
]);

const VALID_INTENTS = new Set<PlanIntent>(['chat', 'question', 'action', 'screen_help']);
const VALID_RISKS = new Set<RiskLevel>(['low', 'medium', 'high']);
const VALID_TOOL_STATUSES = new Set<ToolResultStatus>(['ok', 'cancelled', 'error']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Derives the HTTP /health endpoint URL from a WebSocket URL.
 * Supports ws://, wss://, trailing slashes, and query strings.
 */
export function deriveHealthUrl(wsUrl: string): string {
  const clean = wsUrl.trim() || DEFAULT_WS_URL;
  try {
    const url = new URL(clean);
    url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    url.pathname = url.pathname.replace(/\/ws\/?$/, '/health');
    if (url.pathname === '/' || url.pathname === '') {
      url.pathname = '/health';
    }
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return clean.replace(/^ws/, 'http').replace(/\/ws\/?$/, '/health');
  }
}

/**
 * Exponential backoff delay for WebSocket reconnection:
 * 1s -> 2s -> 4s -> 8s -> max 10s
 */
export function getReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(MAX_RECONNECT_DELAY_MS, 1_000 * 2 ** safeAttempt);
}

/**
 * Transitions connection label from reconnecting to offline after 3 failed retries.
 */
export function getConnectionStatusAfterClose(attempt: number): ConnectionStatus {
  return attempt >= 3 ? 'offline' : 'reconnecting';
}

function normalizeStep(raw: unknown): PlanStep | null {
  if (!isRecord(raw)) return null;
  const tool = typeof raw.tool === 'string' ? raw.tool : '';
  const target = typeof raw.target === 'string' ? raw.target : '';
  const description = typeof raw.description === 'string' ? raw.description : '';
  const step: PlanStep = { tool, target, description };
  if (isRecord(raw.args)) {
    step.args = raw.args;
  }
  return step;
}

function normalizePlan(raw: unknown): BrainPlan | null {
  if (raw === null || raw === undefined) return null;
  if (!isRecord(raw)) return null;
  const rawIntent = typeof raw.intent === 'string' ? raw.intent : 'action';
  const intent: PlanIntent = VALID_INTENTS.has(rawIntent as PlanIntent)
    ? (rawIntent as PlanIntent)
    : 'action';
  const rawRisk = typeof raw.risk_level === 'string' ? raw.risk_level : 'low';
  const risk_level: RiskLevel = VALID_RISKS.has(rawRisk as RiskLevel)
    ? (rawRisk as RiskLevel)
    : 'low';
  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps = rawSteps.map(normalizeStep).filter((s): s is PlanStep => s !== null);
  return {
    intent,
    spoken_reply: typeof raw.spoken_reply === 'string' ? raw.spoken_reply : '',
    risk_level,
    needs_approval: Boolean(raw.needs_approval),
    steps,
  };
}

/**
 * Safely parses and validates any incoming backend WebSocket JSON packet.
 * Returns null for malformed JSON or unknown/invalid event shapes so the UI never crashes.
 */
export function parseServerMessage(rawData: string): JarvisServerMessage | null {
  if (typeof rawData !== 'string' || !rawData.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || typeof parsed.type !== 'string') return null;
  const ts = typeof parsed.ts === 'string' && parsed.ts ? parsed.ts : new Date().toISOString();

  switch (parsed.type) {
    case 'state': {
      if (typeof parsed.state !== 'string' || !VALID_JARVIS_STATES.has(parsed.state as JarvisState)) {
        return null;
      }
      return {
        type: 'state',
        state: parsed.state as JarvisState,
        detail: typeof parsed.detail === 'string' ? parsed.detail : '',
        ts,
      };
    }
    case 'transcript': {
      const role = parsed.role === 'user' || parsed.role === 'assistant' ? parsed.role : null;
      if (!role) return null;
      return {
        type: 'transcript',
        role,
        text: String(parsed.text ?? ''),
        ts,
      };
    }
    case 'plan': {
      return {
        type: 'plan',
        plan: normalizePlan(parsed.plan),
        ts,
      };
    }
    case 'approval_request': {
      if (typeof parsed.request_id !== 'string' || !parsed.request_id.trim()) return null;
      const step = normalizeStep(parsed.step);
      if (!step) return null;
      return {
        type: 'approval_request',
        request_id: parsed.request_id,
        risk_level: parsed.risk_level === 'high' ? 'high' : 'medium',
        step,
        ts,
      };
    }
    case 'tool_result': {
      const rawStatus = typeof parsed.status === 'string' ? parsed.status : 'ok';
      const status: ToolResultStatus = VALID_TOOL_STATUSES.has(rawStatus as ToolResultStatus)
        ? (rawStatus as ToolResultStatus)
        : 'ok';
      return {
        type: 'tool_result',
        tool: String(parsed.tool ?? ''),
        status,
        output: String(parsed.output ?? ''),
        ts,
      };
    }
    case 'mcp_status': {
      const connected: McpServerStatus[] = Array.isArray(parsed.connected)
        ? parsed.connected
            .filter(isRecord)
            .map((entry) => ({
              name: String(entry.name ?? 'unnamed'),
              risk: String(entry.risk ?? 'unknown'),
              tools: Number.isFinite(Number(entry.tools)) ? Math.max(0, Number(entry.tools)) : 0,
            }))
        : [];
      const builtin_count = Number.isFinite(Number(parsed.builtin_count))
        ? Math.max(0, Number(parsed.builtin_count))
        : 0;
      return {
        type: 'mcp_status',
        connected,
        builtin_count,
        ts,
      };
    }
    case 'error': {
      return {
        type: 'error',
        message: String(parsed.message ?? 'Unknown backend error.'),
        ts,
      };
    }
    default:
      return null;
  }
}

export function buildClientPayload<
  T extends
    | Omit<Extract<JarvisClientMessage, { type: 'user_command' }>, 'ts'>
    | Omit<Extract<JarvisClientMessage, { type: 'approval_response' }>, 'ts'>
    | Omit<Extract<JarvisClientMessage, { type: 'toggle_mic' }>, 'ts'>
    | Omit<Extract<JarvisClientMessage, { type: 'cancel_turn' }>, 'ts'>,
>(payload: T, nowIso: string = new Date().toISOString()): T & { ts: string } {
  return { ...payload, ts: nowIso };
}

export function getApprovalSecondsLeft(expiresAtMs: number | null, nowMs: number = Date.now()): number {
  if (!expiresAtMs) return 0;
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
}

export function shouldAutoScroll(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  thresholdPx: number = 56
): boolean {
  return scrollHeight - (scrollTop + clientHeight) <= thresholdPx;
}

export function formatClockTime(isoOrDate?: string | Date): string {
  const date = isoOrDate instanceof Date ? isoOrDate : isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export interface JarvisStateMeta {
  label: string;
  headline: string;
  subline: string;
  ariaLabel: string;
  color: string;
}

export function getJarvisStateMeta(state: JarvisState): JarvisStateMeta {
  switch (state) {
    case 'listening':
      return {
        label: 'LISTENING',
        headline: 'Listening…',
        subline: 'Microphone active — speak your command',
        ariaLabel: 'JARVIS Listening',
        color: '#FB923C',
      };
    case 'thinking':
      return {
        label: 'THINKING',
        headline: 'Thinking',
        subline: 'Building structured action plan',
        ariaLabel: 'JARVIS Thinking',
        color: '#FCD34D',
      };
    case 'awaiting_approval':
      return {
        label: 'AWAITING APPROVAL',
        headline: 'Approval required',
        subline: 'Review action details before continuing',
        ariaLabel: 'JARVIS Awaiting Approval',
        color: '#F97316',
      };
    case 'executing':
      return {
        label: 'EXECUTING',
        headline: 'Executing',
        subline: 'Running approved tool call',
        ariaLabel: 'JARVIS Executing',
        color: '#FBBF24',
      };
    case 'speaking':
      return {
        label: 'SPEAKING',
        headline: 'Speaking',
        subline: 'Playing voice confirmation',
        ariaLabel: 'JARVIS Speaking',
        color: '#FEF3C7',
      };
    case 'error':
      return {
        label: 'ERROR',
        headline: 'Attention needed',
        subline: 'Review the error banner below',
        ariaLabel: 'JARVIS Error',
        color: '#EF4444',
      };
    case 'idle':
    default:
      return {
        label: 'IDLE',
        headline: 'How can I help?',
        subline: 'Type a command or enable wake-word mic',
        ariaLabel: 'JARVIS Idle',
        color: '#FBBF24',
      };
  }
}

export function getRiskBadgeStyle(risk: string): { color: string; border: string; bg: string } {
  switch (risk.toLowerCase()) {
    case 'high':
      return {
        color: '#FCA5A5',
        border: 'rgba(239, 68, 68, 0.45)',
        bg: 'rgba(239, 68, 68, 0.12)',
      };
    case 'medium':
      return {
        color: '#FDBA74',
        border: 'rgba(249, 115, 22, 0.48)',
        bg: 'rgba(249, 115, 22, 0.12)',
      };
    case 'low':
    default:
      return {
        color: '#FDE68A',
        border: 'rgba(251, 191, 36, 0.34)',
        bg: 'rgba(245, 158, 11, 0.1)',
      };
  }
}

export function isBusyState(state: JarvisState): boolean {
  return (
    state === 'listening' ||
    state === 'thinking' ||
    state === 'awaiting_approval' ||
    state === 'executing' ||
    state === 'speaking'
  );
}
