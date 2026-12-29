# JARVIS HUD — Complete Functional Specification & Runnable Core

This file defines **every required function, state, data contract, button action, and edge case** your redesigned JARVIS HUD must support to work seamlessly with **`backend/server.py`**. Visual styling (colors, fonts, layout, animations) is intentionally left open—drop any redesign you want on top of the runnable hook and functional shell included below, and every wire will stay connected.

---

## 1. Complete Functional Architecture

```mermaid
flowchart LR
    subgraph HUD["Redesigned React HUD (Any Visual Style)"]
        O["1. Orb State Machine<br/>(7 states)"]
        C["2. Connection & Health<br/>(WS + /health)"]
        I["3. Command & Toggles<br/>(Text · Mic · Screen · Cancel)"]
        T["4. Live Transcript Feed"]
        P["5. Execution Pipeline &<br/>Planner JSON Inspector"]
        A["6. Preview & Approval Gate<br/>(60s fail-closed timer)"]
        M["7. Connected MCP Hands<br/>Panel"]
        E["8. Error / Toast Banner"]
    end

    HOOK["useJarvisSocket.ts<br/>Single Source of Truth"]
    PY["backend/server.py<br/>ws://127.0.0.1:8000/ws"]

    O & C & I & T & P & A & M & E <--> HOOK
    HOOK <-->|"JSON WebSocket"| PY
```

---

## 2. Mandatory Functional Modules (100% Checklist)

### Module 1 — Connection & Backend Lifecycle

* **Connect automatically on mount** to `ws://127.0.0.1:8000/ws` (configurable via `VITE_JARVIS_WS_URL`).
* **Auto-reconnect with exponential backoff** (`1s → 2s → 4s → 8s → max 10s`) when the backend restarts or drops.
* **Explicit connection states shown to user:** `connecting` | `online` | `reconnecting` | `offline`.
* **Disable action buttons safely** when `connected === false` (so typed commands aren’t silently lost).
* **Optional `/health` check** (`GET http://127.0.0.1:8000/health`) to display whether `ears_ready` (mic/wake word) and `voice_ready` (Kokoro TTS) are available—degrading gracefully to text-only mode if either is `false`.

### Module 2 — Orb State Machine (7 Exact States)

Your orb (whether 2D canvas, SVG, 3D, or minimal circle) must visually distinguish all **7 states** driven strictly by the backend `state` event:

| State | Meaning | Required Visual/ARIA Behavior |
| --- | --- | --- |
| `idle` | Waiting for *"Hey Jarvis"* or typed command | Calm resting animation; `aria-label="JARVIS Idle"` |
| `listening` | Recording user voice from mic | Active input animation (mic open) |
| `thinking` | `brain.py` calling Gemini & building `BrainPlan` | Processing pulse / spinner |
| `awaiting_approval` | **Paused!** Risky step waiting for human decision | Locked/attention alert state (must clearly stand out) |
| `executing` | `hands.py` running an approved tool or MCP call | Active progress state |
| `speaking` | `voice.py` playing spoken audio via Kokoro | Speech rhythm / output pulse |
| `error` | Runtime or API error occurred | Brief alert state + readable message in Module 8 |

### Module 3 — Command Input & Controls Bar

* **Text command input:** Enter key sends, `Shift+Enter` (if multiline) inserts newline. Ignores blank/whitespace-only submissions.
* **Submit / Send button:** Disabled while `connected === false` or while `state !== "idle"` (prevents overlapping turns).
* **Screen Eyes toggle (`includeScreen`):** Boolean checkbox/toggle sending `include_screen: true/false` with the next command so `brain.py` attaches a live monitor screenshot only when wanted.
* **Mic / Wake-Word toggle (`micEnabled`):** Calls `toggle_mic(true/false)` to turn background *"Hey Jarvis"* listening on or off. Must show a clear **unavailable/disabled** state if `/health` reports `ears_ready: false`.
* **Cancel / Stop button:** Visible whenever `state === "awaiting_approval"` (or busy); sends `cancel_turn` to immediately deny any waiting approval.
* **Optional Quick Clear button:** Clears local UI transcript/results history without disconnecting from the backend.

### Module 4 — Live Transcript Feed

* Displays chronological messages (`role: "user" | "assistant"`, `text`, `ts`).
* Auto-scrolls to the newest entry on update (without breaking manual scroll-up if you’re reading older turns).
* Clearly differentiates **User** messages from **JARVIS** messages, including a subtle timestamp.

### Module 5 — Execution Pipeline & Planner JSON Inspector

Provide two tabs or panels fed by `plan` and `toolResults`:

* **Execution Pipeline view:**
  * Shows `plan.intent` (`chat` | `question` | `action` | `screen_help`) and `plan.risk_level` (`low` | `medium` | `high`).
  * Lists every step in `plan.steps[]` (`tool`, `target`, `description`).
  * Matches each executed tool result (`tool`, `status: "ok" | "cancelled" | "error"`, `output`).
  * Treats `output` strictly as **plain text** (never `dangerouslySetInnerHTML`, never `eval`!).
* **Planner JSON view:**
  * Renders `JSON.stringify(plan, null, 2)` in a scrollable code block.
  * Includes a **Copy JSON** button for debugging.

### Module 6 — Preview Before Action Approval Gate (Critical Safety Feature)

* **Must appear automatically** whenever `pendingApproval !== null` (never hidden inside a collapsed tab!).
* **Displays verbatim from the backend:**
  * `pendingApproval.risk_level` (`medium` or `high`)
  * `pendingApproval.step.tool`
  * `pendingApproval.step.target`
  * `pendingApproval.step.description`
  * `pendingApproval.step.args` (formatted JSON, if present)
* **Two explicit actions:**
  * **Approve** → calls `respondApproval(request_id, true)`
  * **Reject** → calls `respondApproval(request_id, false)`
* **60-second fail-closed countdown:** Counts down from `60s` so the user knows the backend will auto-deny (`cancelled`) if no decision is made.
* **Double-click guard:** Both buttons disable immediately once clicked.
* **Keyboard shortcuts (optional but recommended):** `Escape` = Reject.

### Module 7 — Connected MCP Hands Panel

* Displays every active MCP server returned by `mcp_status` (`name`, `tools` count, `risk` level).
* Displays `builtin_count` (the 6 safe built-in tools from `hands.py`).
* Shows a clear empty state if no external MCP servers are enabled (*“Built-in safe tools active — enable servers in `mcp_servers.json`”*).
* Never displays secrets or `.env` values.

### Module 8 — Error & Status Notification Banner

* Displays `lastError` whenever the backend emits `{ type: "error", message }` or when `state === "error"`.
* Includes a **Dismiss** button so errors don’t stay stuck forever.
* Never crashes or blanks the screen on a malformed WebSocket JSON packet.

---

## 3. Exact Backend Protocol Contract (Do Not Change Keys)

* **WebSocket endpoint:** `ws://127.0.0.1:8000/ws`
* **Health endpoint:** `GET http://127.0.0.1:8000/health`

### Client → Server Messages

```json
{ "type": "user_command", "text": "What time is it?", "include_screen": false, "ts": "..." }
{ "type": "approval_response", "request_id": "a1b2c3d4", "approved": true, "ts": "..." }
{ "type": "toggle_mic", "enabled": true, "ts": "..." }
{ "type": "cancel_turn", "ts": "..." }
```

### Server → Client Messages

```json
{ "type": "state", "state": "idle|listening|thinking|awaiting_approval|executing|speaking|error", "detail": "...", "ts": "..." }
{ "type": "transcript", "role": "user|assistant", "text": "...", "ts": "..." }
{ "type": "plan", "plan": { "intent": "...", "spoken_reply": "...", "risk_level": "...", "needs_approval": false, "steps": [] }, "ts": "..." }
{ "type": "approval_request", "request_id": "a1b2c3d4", "risk_level": "medium|high", "step": { "tool": "...", "target": "...", "description": "...", "args": {} }, "ts": "..." }
{ "type": "tool_result", "tool": "...", "status": "ok|cancelled|error", "output": "...", "ts": "..." }
{ "type": "mcp_status", "connected": [{ "name": "fetch", "risk": "low", "tools": 1 }], "builtin_count": 6, "ts": "..." }
{ "type": "error", "message": "...", "ts": "..." }
```

---

## 4. Runnable Hook — `src/hooks/useJarvisSocket.ts`

Drop this directly into your React + Vite + TypeScript project. It implements **100% of the networking, state machine, reconnects, health polling, approval timer, and message guards**.

```ts
import { useCallback, useEffect, useRef, useState } from "react";

export type JarvisState =
  | "idle"
  | "listening"
  | "thinking"
  | "awaiting_approval"
  | "executing"
  | "speaking"
  | "error";

export type ConnectionStatus = "connecting" | "online" | "reconnecting" | "offline";

export interface PlanStep {
  tool: string;
  target: string;
  description: string;
  args?: Record<string, unknown>;
}

export interface BrainPlan {
  intent: "chat" | "question" | "action" | "screen_help";
  spoken_reply: string;
  risk_level: "low" | "medium" | "high";
  needs_approval: boolean;
  steps: PlanStep[];
}

export interface ApprovalRequest {
  request_id: string;
  risk_level: "medium" | "high";
  step: PlanStep;
  expires_at: number; // Epoch ms for 60s fail-closed countdown
}

export interface ToolResult {
  tool: string;
  status: "ok" | "cancelled" | "error";
  output: string;
  ts: string;
}

export interface TranscriptItem {
  role: "user" | "assistant";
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

const WS_URL =
  (import.meta as { env?: Record<string, string> }).env?.VITE_JARVIS_WS_URL ||
  "ws://127.0.0.1:8000/ws";

const HEALTH_URL = WS_URL.replace(/^ws/, "http").replace(/\/ws$/, "/health");
const APPROVAL_TIMEOUT_MS = 60_000;

export function useJarvisSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>("connecting");
  const [health, setHealth] = useState<BackendHealth>({ ears_ready: false, voice_ready: false });
  const [state, setState] = useState<JarvisState>("idle");
  const [detail, setDetail] = useState("Connecting to backend...");
  const [micEnabled, setMicEnabled] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [plan, setPlan] = useState<BrainPlan | null>(null);
  const [pendingApproval, setPendingApproval] = useState<ApprovalRequest | null>(null);
  const [approvalSecondsLeft, setApprovalSecondsLeft] = useState<number>(0);
  const [toolResults, setToolResults] = useState<ToolResult[]>([]);
  const [mcpServers, setMcpServers] = useState<McpServerStatus[]>([]);
  const [builtinCount, setBuiltinCount] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const connected = connectionStatus === "online";

  // Check /health once connected to learn mic/voice availability
  const refreshHealth = useCallback(async () => {
    try {
      const res = await fetch(HEALTH_URL);
      if (!res.ok) return;
      const data = await res.json();
      if (mountedRef.current) {
        setHealth({
          ears_ready: Boolean(data.ears_ready),
          voice_ready: Boolean(data.voice_ready),
        });
      }
    } catch {
      // Backend still starting; WS reconnect handles retry
    }
  }, []);

  // Countdown timer for active Approval Gate
  useEffect(() => {
    if (!pendingApproval) {
      setApprovalSecondsLeft(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((pendingApproval.expires_at - Date.now()) / 1000));
      setApprovalSecondsLeft(left);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [pendingApproval]);

  // WebSocket lifecycle with exponential backoff reconnect
  useEffect(() => {
    mountedRef.current = true;
    let attempt = 0;

    const connect = () => {
      if (!mountedRef.current) return;
      setConnectionStatus(attempt === 0 ? "connecting" : "reconnecting");

      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        if (!mountedRef.current) return;
        setConnectionStatus("online");
        setLastError(null);
        refreshHealth();
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          switch (msg.type) {
            case "state":
              setState(msg.state);
              setDetail(msg.detail || "");
              if (msg.state !== "awaiting_approval") {
                setPendingApproval(null);
              }
              break;
            case "transcript":
              setTranscript((prev) => [
                ...prev,
                { role: msg.role, text: String(msg.text || ""), ts: msg.ts || new Date().toISOString() },
              ]);
              break;
            case "plan":
              setPlan(msg.plan || null);
              break;
            case "approval_request":
              setPendingApproval({
                request_id: String(msg.request_id),
                risk_level: msg.risk_level === "high" ? "high" : "medium",
                step: msg.step,
                expires_at: Date.now() + APPROVAL_TIMEOUT_MS,
              });
              break;
            case "tool_result":
              setToolResults((prev) => [
                {
                  tool: String(msg.tool || ""),
                  status: msg.status || "ok",
                  output: String(msg.output || ""),
                  ts: msg.ts || new Date().toISOString(),
                },
                ...prev,
              ]);
              setPendingApproval(null);
              break;
            case "mcp_status":
              setMcpServers(Array.isArray(msg.connected) ? msg.connected : []);
              setBuiltinCount(Number(msg.builtin_count || 0));
              break;
            case "error":
              setLastError(String(msg.message || "Unknown backend error."));
              break;
          }
        } catch {
          // Ignore malformed payloads cleanly
        }
      };

      ws.onerror = () => {
        // onclose will trigger reconnect
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        setConnectionStatus(attempt >= 3 ? "offline" : "reconnecting");
        setDetail("Backend offline — retrying...");
        setPendingApproval(null);
        setMicEnabled(false);
        const delay = Math.min(10_000, 1_000 * 2 ** attempt++);
        reconnectTimer.current = window.setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      mountedRef.current = false;
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [refreshHealth]);

  const sendJson = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ ...payload, ts: new Date().toISOString() }));
      return true;
    }
    return false;
  }, []);

  const sendCommand = useCallback(
    (text: string, includeScreen = false) => {
      const cleaned = text.trim();
      if (!cleaned || !connected || state !== "idle") return false;
      return sendJson({ type: "user_command", text: cleaned, include_screen: includeScreen });
    },
    [connected, state, sendJson]
  );

  const respondApproval = useCallback(
    (requestId: string, approved: boolean) => {
      setPendingApproval(null);
      return sendJson({ type: "approval_response", request_id: requestId, approved });
    },
    [sendJson]
  );

  const toggleMic = useCallback(
    (enabled: boolean) => {
      if (!connected) return false;
      setMicEnabled(enabled);
      return sendJson({ type: "toggle_mic", enabled });
    },
    [connected, sendJson]
  );

  const cancelTurn = useCallback(() => {
    setPendingApproval(null);
    return sendJson({ type: "cancel_turn" });
  }, [sendJson]);

  const clearHistory = useCallback(() => {
    setTranscript([]);
    setToolResults([]);
    setPlan(null);
  }, []);

  const dismissError = useCallback(() => setLastError(null), []);

  return {
    connected,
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
  };
}
```

---

## 5. Runnable Functional Shell — `src/App.tsx` (Unstyled Logic Reference)

This bare-bones component wires **every single mandatory function** with zero locked-in visual design—you can either run it right away to prove 100% end-to-end functionality, or swap its JSX tags/classes with your redesigned HUD while keeping every handler intact:

```tsx
import React, { useEffect, useRef, useState } from "react";
import { useJarvisSocket } from "./hooks/useJarvisSocket";

export default function App() {
  const jarvis = useJarvisSocket();
  const [input, setInput] = useState("");
  const [includeScreen, setIncludeScreen] = useState(false);
  const [activeTab, setActiveTab] = useState<"pipeline" | "json">("pipeline");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [jarvis.transcript]);

  // Escape key immediately denies pending approval (safety shortcut)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && jarvis.pendingApproval) {
        jarvis.respondApproval(jarvis.pendingApproval.request_id, false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [jarvis.pendingApproval, jarvis.respondApproval]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (jarvis.sendCommand(input, includeScreen)) {
      setInput("");
    }
  };

  return (
    <main>
      {/* 1. Connection & Health Header */}
      <header>
        <strong>JARVIS</strong>
        <span>Status: {jarvis.connectionStatus}</span>
        <span>Detail: {jarvis.detail}</span>
        <span>Mic HW: {jarvis.health.ears_ready ? "Ready" : "Unavailable"}</span>
        <span>Voice HW: {jarvis.health.voice_ready ? "Ready" : "Text-only"}</span>
      </header>

      {/* 2. Error Banner */}
      {jarvis.lastError && (
        <div role="alert">
          <span>Error: {jarvis.lastError}</span>
          <button onClick={jarvis.dismissError}>Dismiss</button>
        </div>
      )}

      {/* 3. Orb Slot (Replace with your redesigned animated orb) */}
      <section aria-label={`JARVIS ${jarvis.state}`} data-state={jarvis.state}>
        <div>Orb State: {jarvis.state}</div>
      </section>

      {/* 4. Preview Before Action Approval Gate (ALWAYS visible when pending) */}
      {jarvis.pendingApproval && (
        <section role="dialog" aria-label="Approval required">
          <h2>Approval Required ({jarvis.pendingApproval.risk_level.toUpperCase()})</h2>
          <p>Auto-denies in {jarvis.approvalSecondsLeft}s</p>
          <p>Tool: {jarvis.pendingApproval.step.tool}</p>
          <p>Target: {jarvis.pendingApproval.step.target}</p>
          <p>Action: {jarvis.pendingApproval.step.description}</p>
          {jarvis.pendingApproval.step.args && (
            <pre>{JSON.stringify(jarvis.pendingApproval.step.args, null, 2)}</pre>
          )}
          <button
            onClick={() => jarvis.respondApproval(jarvis.pendingApproval!.request_id, true)}
          >
            Approve
          </button>
          <button
            onClick={() => jarvis.respondApproval(jarvis.pendingApproval!.request_id, false)}
          >
            Reject
          </button>
        </section>
      )}

      {/* 5. Controls & Command Input */}
      <form onSubmit={handleSubmit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a command for JARVIS..."
          disabled={!jarvis.connected || jarvis.state !== "idle"}
        />
        <label>
          <input
            type="checkbox"
            checked={includeScreen}
            onChange={(e) => setIncludeScreen(e.target.checked)}
          />
          Attach Screen
        </label>
        <button type="submit" disabled={!jarvis.connected || jarvis.state !== "idle" || !input.trim()}>
          Send
        </button>
        <button
          type="button"
          disabled={!jarvis.connected || !jarvis.health.ears_ready}
          onClick={() => jarvis.toggleMic(!jarvis.micEnabled)}
        >
          {jarvis.micEnabled ? "Mic ON" : "Mic OFF"}
        </button>
        {jarvis.state === "awaiting_approval" && (
          <button type="button" onClick={jarvis.cancelTurn}>
            Cancel
          </button>
        )}
        <button type="button" onClick={jarvis.clearHistory}>
          Clear Log
        </button>
      </form>

      {/* 6. Live Transcript */}
      <section aria-label="Transcript">
        <h3>Transcript</h3>
        {jarvis.transcript.map((item, i) => (
          <p key={`${item.ts}-${i}`}>
            <strong>{item.role}:</strong> {item.text}
          </p>
        ))}
        <div ref={bottomRef} />
      </section>

      {/* 7. Execution Pipeline & Planner JSON Tabs */}
      <section aria-label="Execution inspector">
        <button onClick={() => setActiveTab("pipeline")}>Execution Pipeline</button>
        <button onClick={() => setActiveTab("json")}>Planner JSON</button>

        {activeTab === "pipeline" ? (
          <div>
            <h4>Planned Steps ({jarvis.plan?.risk_level || "none"})</h4>
            <ul>
              {jarvis.plan?.steps.map((s, i) => (
                <li key={i}>
                  {s.tool} → {s.target}: {s.description}
                </li>
              ))}
            </ul>
            <h4>Tool Results</h4>
            <ul>
              {jarvis.toolResults.map((r, i) => (
                <li key={`${r.ts}-${i}`}>
                  [{r.status}] {r.tool}: {r.output}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div>
            <button
              onClick={() =>
                jarvis.plan && navigator.clipboard.writeText(JSON.stringify(jarvis.plan, null, 2))
              }
              disabled={!jarvis.plan}
            >
              Copy JSON
            </button>
            <pre>{jarvis.plan ? JSON.stringify(jarvis.plan, null, 2) : "No plan yet."}</pre>
          </div>
        )}
      </section>

      {/* 8. Connected MCP Hands */}
      <section aria-label="Connected MCP Hands">
        <h3>Connected MCP Hands</h3>
        <p>Built-in safe tools: {jarvis.builtinCount}</p>
        {jarvis.mcpServers.length === 0 ? (
          <p>No external MCP servers active (enable in mcp_servers.json).</p>
        ) : (
          <ul>
            {jarvis.mcpServers.map((s) => (
              <li key={s.name}>
                {s.name} — {s.tools} tools ({s.risk} risk)
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
```

---

## 6. Functional Verification Checklist (Test Any Redesign Against This)

Before calling your redesigned HUD complete, verify every box below:

* \[ \] Shows **Offline / Reconnecting** cleanly when `server.py` is stopped, and reconnects automatically when started.
* \[ \] Displays all **7 orb states** accurately (`data-state` changes live).
* \[ \] Disables Send/Mic cleanly when offline or when `ears_ready` is `false`.
* \[ \] **Attach Screen** sends `include_screen: true` and lets Gemini inspect your screen.
* \[ \] **Transcript** updates live for both `user` and `assistant` messages and auto-scrolls.
* \[ \] **Execution Pipeline** and **Planner JSON** (with **Copy JSON**) both update on every turn.
* \[ \] **Approval Gate** pops up visibly on `medium`/`high` risk actions, displays the **60s countdown**, blocks execution on **Reject** or `Escape`, and executes only on **Approve**.
* \[ \] **MCP Hands Panel** shows built-in count + every enabled MCP server from `mcp_servers.json`.
* \[ \] **Error Banner** renders backend error text cleanly and can be dismissed.
* \[ \] Never renders raw HTML/JS from tool outputs or displays any `.env` secret.