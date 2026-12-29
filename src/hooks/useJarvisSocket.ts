import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APPROVAL_TIMEOUT_MS,
  DEFAULT_WS_URL,
  type ApprovalRequest,
  type BackendHealth,
  type BrainPlan,
  type ConnectionStatus,
  type JarvisServerMessage,
  type JarvisState,
  type McpServerStatus,
  type ToolResult,
  type TranscriptItem,
  buildClientPayload,
  deriveHealthUrl,
  getApprovalSecondsLeft,
  getConnectionStatusAfterClose,
  getReconnectDelayMs,
  parseServerMessage,
} from '../lib/jarvisProtocol';
import { buildPreviewInitPackets, classifyPreviewTurn } from '../lib/previewScenario';

const WS_URL =
  (import.meta as { env?: Record<string, string> }).env?.VITE_JARVIS_WS_URL || DEFAULT_WS_URL;

const HEALTH_URL = deriveHealthUrl(WS_URL);

export function useJarvisSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const previewTimersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const previewModeRef = useRef(false);
  const pendingApprovalRef = useRef<ApprovalRequest | null>(null);
  const respondedIdsRef = useRef<Set<string>>(new Set());
  const attemptRef = useRef(0);
  const connectRef = useRef<() => void>(() => {});

  const [previewMode, setPreviewMode] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [health, setHealth] = useState<BackendHealth>({ ears_ready: false, voice_ready: false });
  const [state, setState] = useState<JarvisState>('idle');
  const [detail, setDetail] = useState('Connecting to backend…');
  const [micEnabled, setMicEnabled] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [plan, setPlan] = useState<BrainPlan | null>(null);
  const [pendingApproval, setPendingApproval] = useState<ApprovalRequest | null>(null);
  const [approvalSecondsLeft, setApprovalSecondsLeft] = useState<number>(0);
  const [toolResults, setToolResults] = useState<ToolResult[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerStatus[]>([]);
  const [builtinCount, setBuiltinCount] = useState<number>(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const connected = connectionStatus === 'online' || previewMode;

  useEffect(() => {
    pendingApprovalRef.current = pendingApproval;
  }, [pendingApproval]);

  useEffect(() => {
    previewModeRef.current = previewMode;
  }, [previewMode]);

  const clearPreviewTimers = useCallback(() => {
    for (const id of previewTimersRef.current) {
      window.clearTimeout(id);
    }
    previewTimersRef.current = [];
  }, []);

  const schedulePreview = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      if (mountedRef.current && previewModeRef.current) {
        fn();
      }
    }, ms);
    previewTimersRef.current.push(id);
    return id;
  }, []);

  const applyServerMessage = useCallback((msg: JarvisServerMessage) => {
    switch (msg.type) {
      case 'state':
        setState(msg.state);
        setDetail(msg.detail);
        if (msg.state !== 'awaiting_approval') {
          setPendingApproval(null);
        }
        if (msg.state === 'error' && msg.detail) {
          setLastError((prev) => prev ?? msg.detail);
        }
        break;
      case 'transcript':
        setTranscript((prev) => [
          ...prev,
          { role: msg.role, text: msg.text, ts: msg.ts },
        ]);
        break;
      case 'plan':
        setPlan(msg.plan);
        break;
      case 'approval_request':
        respondedIdsRef.current.delete(msg.request_id);
        setPendingApproval({
          request_id: msg.request_id,
          risk_level: msg.risk_level,
          step: msg.step,
          expires_at: Date.now() + APPROVAL_TIMEOUT_MS,
        });
        break;
      case 'tool_result':
        setToolResults((prev) => [
          {
            tool: msg.tool,
            status: msg.status,
            output: msg.output,
            ts: msg.ts,
          },
          ...prev,
        ]);
        setPendingApproval(null);
        break;
      case 'mcp_status':
        setMcpServers(msg.connected);
        setBuiltinCount(msg.builtin_count);
        break;
      case 'error':
        setLastError(msg.message);
        break;
    }
  }, []);

  const refreshHealth = useCallback(async () => {
    if (previewModeRef.current) return;
    try {
      const res = await fetch(HEALTH_URL);
      if (!res.ok) return;
      const data: unknown = await res.json();
      if (mountedRef.current && data && typeof data === 'object') {
        const record = data as Record<string, unknown>;
        setHealth({
          ears_ready: Boolean(record.ears_ready),
          voice_ready: Boolean(record.voice_ready),
        });
      }
    } catch {
      // Backend still starting; WebSocket reconnect handles retry
    }
  }, []);

  // Fail-closed 60s Approval Gate countdown
  useEffect(() => {
    if (!pendingApproval) {
      setApprovalSecondsLeft(0);
      return;
    }
    const tick = () => {
      const left = getApprovalSecondsLeft(pendingApproval.expires_at, Date.now());
      setApprovalSecondsLeft(left);
      if (left === 0 && previewModeRef.current && pendingApprovalRef.current) {
        const expired = pendingApprovalRef.current;
        setPendingApproval(null);
        applyServerMessage({
          type: 'tool_result',
          tool: expired.step.tool,
          status: 'cancelled',
          output: 'Approval timed out after 60s (fail-closed auto-deny).',
          ts: new Date().toISOString(),
        });
        applyServerMessage({
          type: 'state',
          state: 'idle',
          detail: 'Action auto-denied after 60s timeout',
          ts: new Date().toISOString(),
        });
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [applyServerMessage, pendingApproval]);

  // WebSocket lifecycle with exponential backoff (1s -> 2s -> 4s -> 8s -> max 10s)
  useEffect(() => {
    mountedRef.current = true;

    const connect = () => {
      if (!mountedRef.current || previewModeRef.current) return;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const prevWs = wsRef.current;
      if (prevWs && (prevWs.readyState === WebSocket.OPEN || prevWs.readyState === WebSocket.CONNECTING)) {
        prevWs.onclose = null;
        prevWs.close();
      }

      setConnectionStatus(attemptRef.current === 0 ? 'connecting' : 'reconnecting');

      let ws: WebSocket;
      try {
        ws = new WebSocket(WS_URL);
      } catch {
        const delay = getReconnectDelayMs(attemptRef.current);
        setConnectionStatus(getConnectionStatusAfterClose(attemptRef.current));
        setDetail('Backend offline — retrying…');
        attemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
        return;
      }

      wsRef.current = ws;

      ws.onopen = () => {
        attemptRef.current = 0;
        if (!mountedRef.current || previewModeRef.current) {
          ws.close();
          return;
        }
        setConnectionStatus('online');
        setDetail('Connected to JARVIS backend');
        setLastError(null);
        void refreshHealth();
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current || previewModeRef.current) return;
        const parsed = parseServerMessage(typeof event.data === 'string' ? event.data : '');
        if (parsed) {
          applyServerMessage(parsed);
        }
      };

      ws.onerror = () => {
        // onclose handles backoff reconnect
      };

      ws.onclose = () => {
        if (!mountedRef.current || previewModeRef.current) return;
        const currentAttempt = attemptRef.current;
        setConnectionStatus(getConnectionStatusAfterClose(currentAttempt));
        setDetail('Backend offline — retrying…');
        setPendingApproval(null);
        setMicEnabled(false);
        const delay = getReconnectDelayMs(currentAttempt);
        attemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };
    };

    connectRef.current = connect;
    connect();

    return () => {
      mountedRef.current = false;
      clearPreviewTimers();
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [applyServerMessage, clearPreviewTimers, refreshHealth]);

  const reconnectNow = useCallback(() => {
    clearPreviewTimers();
    previewModeRef.current = false;
    setPreviewMode(false);
    attemptRef.current = 0;
    setLastError(null);
    setDetail('Connecting to backend…');
    connectRef.current();
  }, [clearPreviewTimers]);

  const enterPreviewMode = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    clearPreviewTimers();
    previewModeRef.current = true;
    setPreviewMode(true);
    setConnectionStatus('online');
    setHealth({ ears_ready: true, voice_ready: false });
    setLastError(null);
    setPendingApproval(null);
    setMicEnabled(false);
    for (const pkt of buildPreviewInitPackets()) {
      applyServerMessage(pkt);
    }
  }, [applyServerMessage, clearPreviewTimers]);

  const exitPreviewMode = useCallback(() => {
    clearPreviewTimers();
    previewModeRef.current = false;
    setPreviewMode(false);
    setHealth({ ears_ready: false, voice_ready: false });
    setMicEnabled(false);
    setPendingApproval(null);
    setMcpServers([]);
    setBuiltinCount(0);
    attemptRef.current = 0;
    setDetail('Connecting to backend…');
    connectRef.current();
  }, [clearPreviewTimers]);

  const sendJson = useCallback(
    (payload: Parameters<typeof buildClientPayload>[0]) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(buildClientPayload(payload)));
        return true;
      }
      return false;
    },
    []
  );

  const runPreviewCommand = useCallback(
    (cleaned: string, includeScreen: boolean) => {
      clearPreviewTimers();
      const scenario = classifyPreviewTurn(cleaned, includeScreen);
      const now = () => new Date().toISOString();

      applyServerMessage({ type: 'transcript', role: 'user', text: cleaned, ts: now() });
      applyServerMessage({
        type: 'state',
        state: 'thinking',
        detail: includeScreen ? 'Inspecting screen & planning…' : 'Calling planner…',
        ts: now(),
      });

      schedulePreview(() => {
        applyServerMessage({ type: 'plan', plan: scenario.plan, ts: now() });

        if (scenario.errorMessage) {
          applyServerMessage({ type: 'error', message: scenario.errorMessage, ts: now() });
          applyServerMessage({
            type: 'state',
            state: 'error',
            detail: scenario.errorMessage,
            ts: now(),
          });
          applyServerMessage({
            type: 'tool_result',
            tool: scenario.plan.steps[0]?.tool ?? 'runtime',
            status: 'error',
            output: scenario.toolOutput,
            ts: now(),
          });
          schedulePreview(() => {
            applyServerMessage({
              type: 'state',
              state: 'idle',
              detail: 'Ready for next command',
              ts: now(),
            });
          }, 2600);
          return;
        }

        if (scenario.requiresApproval && scenario.approvalRequestId && scenario.plan.steps[0]) {
          applyServerMessage({
            type: 'state',
            state: 'awaiting_approval',
            detail: 'Paused — waiting for Approve or Reject',
            ts: now(),
          });
          applyServerMessage({
            type: 'approval_request',
            request_id: scenario.approvalRequestId,
            risk_level: scenario.approvalRisk ?? 'medium',
            step: scenario.plan.steps[0],
            ts: now(),
          });
          return;
        }

        applyServerMessage({
          type: 'state',
          state: 'executing',
          detail: `Running ${scenario.plan.steps[0]?.tool ?? 'tool'}…`,
          ts: now(),
        });

        schedulePreview(() => {
          applyServerMessage({
            type: 'tool_result',
            tool: scenario.plan.steps[0]?.tool ?? 'builtin',
            status: 'ok',
            output: scenario.toolOutput,
            ts: now(),
          });
          applyServerMessage({
            type: 'transcript',
            role: 'assistant',
            text: scenario.plan.spoken_reply,
            ts: now(),
          });
          applyServerMessage({
            type: 'state',
            state: 'speaking',
            detail: 'Speaking reply…',
            ts: now(),
          });
        }, 900);

        schedulePreview(() => {
          applyServerMessage({
            type: 'state',
            state: 'idle',
            detail: 'Ready for next command',
            ts: now(),
          });
        }, 2300);
      }, 800);
    },
    [applyServerMessage, clearPreviewTimers, schedulePreview]
  );

  const sendCommand = useCallback(
    (text: string, includeScreen = false) => {
      const cleaned = text.trim();
      if (!cleaned || !connected || state !== 'idle') return false;
      if (previewModeRef.current) {
        runPreviewCommand(cleaned, includeScreen);
        return true;
      }
      return sendJson({ type: 'user_command', text: cleaned, include_screen: includeScreen });
    },
    [connected, runPreviewCommand, sendJson, state]
  );

  const respondApproval = useCallback(
    (requestId: string, approved: boolean) => {
      // Double-click guard
      if (respondedIdsRef.current.has(requestId)) return false;
      respondedIdsRef.current.add(requestId);
      const active = pendingApprovalRef.current;
      setPendingApproval(null);

      if (previewModeRef.current) {
        const now = () => new Date().toISOString();
        const toolName = active?.step.tool ?? 'action';
        if (!approved) {
          applyServerMessage({
            type: 'tool_result',
            tool: toolName,
            status: 'cancelled',
            output: 'Rejected by user — no action executed.',
            ts: now(),
          });
          applyServerMessage({
            type: 'transcript',
            role: 'assistant',
            text: 'Action cancelled. Nothing was executed.',
            ts: now(),
          });
          applyServerMessage({
            type: 'state',
            state: 'idle',
            detail: 'Approval rejected',
            ts: now(),
          });
          return true;
        }
        applyServerMessage({
          type: 'state',
          state: 'executing',
          detail: `Executing approved ${toolName}…`,
          ts: now(),
        });
        schedulePreview(() => {
          applyServerMessage({
            type: 'tool_result',
            tool: toolName,
            status: 'ok',
            output: `Approved & executed "${active?.step.target ?? toolName}" (preview).`,
            ts: now(),
          });
          applyServerMessage({
            type: 'transcript',
            role: 'assistant',
            text: `Done. Executed ${toolName} after your approval.`,
            ts: now(),
          });
          applyServerMessage({
            type: 'state',
            state: 'speaking',
            detail: 'Speaking confirmation…',
            ts: now(),
          });
        }, 900);
        schedulePreview(() => {
          applyServerMessage({
            type: 'state',
            state: 'idle',
            detail: 'Ready for next command',
            ts: now(),
          });
        }, 2100);
        return true;
      }

      return sendJson({ type: 'approval_response', request_id: requestId, approved });
    },
    [applyServerMessage, schedulePreview, sendJson]
  );

  const toggleMic = useCallback(
    (enabled: boolean) => {
      if (!connected || !health.ears_ready) return false;
      setMicEnabled(enabled);
      if (previewModeRef.current) {
        const now = () => new Date().toISOString();
        applyServerMessage({
          type: 'state',
          state: enabled ? 'listening' : 'idle',
          detail: enabled ? 'Listening for “Hey Jarvis”… (preview)' : 'Mic paused',
          ts: now(),
        });
        return true;
      }
      return sendJson({ type: 'toggle_mic', enabled });
    },
    [applyServerMessage, connected, health.ears_ready, sendJson]
  );

  const cancelTurn = useCallback(() => {
    clearPreviewTimers();
    const active = pendingApprovalRef.current;
    if (active) {
      respondedIdsRef.current.add(active.request_id);
    }
    setPendingApproval(null);
    setMicEnabled(false);

    if (previewModeRef.current) {
      const now = () => new Date().toISOString();
      if (active) {
        applyServerMessage({
          type: 'tool_result',
          tool: active.step.tool,
          status: 'cancelled',
          output: 'Turn cancelled by user.',
          ts: now(),
        });
      }
      applyServerMessage({
        type: 'state',
        state: 'idle',
        detail: 'Turn cancelled',
        ts: now(),
      });
      return true;
    }

    return sendJson({ type: 'cancel_turn' });
  }, [applyServerMessage, clearPreviewTimers, sendJson]);

  const clearHistory = useCallback(() => {
    setTranscript([]);
    setToolResults([]);
    setPlan(null);
  }, []);

  const dismissError = useCallback(() => {
    setLastError(null);
    setState((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  return {
    wsUrl: WS_URL,
    healthUrl: HEALTH_URL,
    connected,
    previewMode,
    connectionStatus,
    health,
    state,
    detail,
    micEnabled,
    transcript,
    plan,
    pendingApproval,
    approvalSecondsLeft,
    toolResults,
    mcpServers,
    builtinCount,
    lastError,
    sendCommand,
    respondApproval,
    toggleMic,
    cancelTurn,
    clearHistory,
    dismissError,
    refreshHealth,
    reconnectNow,
    enterPreviewMode,
    exitPreviewMode,
  };
}
