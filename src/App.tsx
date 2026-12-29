import { type FormEvent, type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  AlertTriangle,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Minimize2,
  RefreshCw,
  Send,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useJarvisSocket } from './hooks/useJarvisSocket';
import { isBusyState } from './lib/jarvisProtocol';
import { TopStatusBar } from './components/TopStatusBar';
import { VoiceOrb } from './components/VoiceOrb';
import { TranscriptFeed } from './components/TranscriptFeed';
import { DetailsDrawer } from './components/DetailsDrawer';
import { type PipelineTab } from './components/ExecutionPipeline';
import { ApprovalGateCard } from './components/ApprovalGateCard';
import { PermissionsModal } from './components/PermissionsModal';

const PREVIEW_CHIPS = [
  { label: 'Time Check', text: 'What time is it right now?' },
  { label: 'Inspect Screen', text: 'Look at my screen and summarize what is open.' },
  { label: 'Approval Gate', text: 'Send an email to Sara with the Q4 timeline.' },
  { label: 'Trigger Error', text: 'Simulate an API error banner.' },
];

export default function App() {
  const jarvis = useJarvisSocket();
  const [input, setInput] = useState('');
  const [includeScreen, setIncludeScreen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<PipelineTab | 'transcript'>('pipeline');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [orbFullscreen, setOrbFullscreen] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    document.body.dataset.state = jarvis.state;
    document.body.dataset.connection = jarvis.previewMode
      ? 'preview'
      : jarvis.connectionStatus;
    document.body.dataset.fullscreen = orbFullscreen ? 'true' : 'false';
  }, [jarvis.connectionStatus, jarvis.previewMode, jarvis.state, orbFullscreen]);

  // Auto-exit fullscreen if an approval request or error arrives so safety UI is never obscured
  useEffect(() => {
    if (jarvis.pendingApproval || jarvis.state === 'error') {
      setOrbFullscreen(false);
    }
  }, [jarvis.pendingApproval, jarvis.state]);

  // Sync native browser fullscreen exit back to React state
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setOrbFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-resize command textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(112, Math.max(40, el.scrollHeight))}px`;
  }, [input]);

  const enterOrbFullscreen = useCallback(() => {
    if (jarvis.pendingApproval) return;
    setDetailsOpen(false);
    setPermissionsOpen(false);
    setOrbFullscreen(true);
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        void document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // Visual-only fallback in embedded iframes
    }
  }, [jarvis.pendingApproval]);

  const exitOrbFullscreen = useCallback(() => {
    setOrbFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  const submitCommand = useCallback(
    (text: string, screenFlag: boolean = includeScreen) => {
      if (!text.trim()) return;
      if (jarvis.sendCommand(text, screenFlag)) {
        setInput('');
      }
    },
    [includeScreen, jarvis]
  );

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCommand(input);
  };

  const handleTextareaKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitCommand(input);
    }
  };

  const handleOrbClick = () => {
    if (jarvis.state === 'awaiting_approval' && jarvis.pendingApproval) {
      document.querySelector<HTMLButtonElement>('[data-testid="approve-button"]')?.focus();
      return;
    }
    if (jarvis.connected && jarvis.health.ears_ready) {
      jarvis.toggleMic(!jarvis.micEnabled);
    }
  };

  // Global keyboard shortcuts with strict z-order priority
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isEditing =
        tag === 'input' || tag === 'textarea' || Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        if (orbFullscreen) {
          exitOrbFullscreen();
        } else if (permissionsOpen) {
          setPermissionsOpen(false);
        } else if (jarvis.pendingApproval) {
          // Safety shortcut: Escape immediately rejects pending approval
          jarvis.respondApproval(jarvis.pendingApproval.request_id, false);
        } else if (detailsOpen) {
          setDetailsOpen(false);
        }
        return;
      }

      if (isEditing || permissionsOpen || jarvis.pendingApproval) return;

      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        if (orbFullscreen) exitOrbFullscreen();
        else enterOrbFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    detailsOpen,
    enterOrbFullscreen,
    exitOrbFullscreen,
    jarvis,
    orbFullscreen,
    permissionsOpen,
  ]);

  const canSend = jarvis.connected && jarvis.state === 'idle' && Boolean(input.trim());
  const micAvailable = jarvis.connected && jarvis.health.ears_ready;
  const showCancel = jarvis.state === 'awaiting_approval' || isBusyState(jarvis.state);
  const hasHistory =
    jarvis.transcript.length > 0 || jarvis.toolResults.length > 0 || Boolean(jarvis.plan);
  const inspectorCount = jarvis.toolResults.length + (jarvis.plan ? 1 : 0);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-state={jarvis.state}
        data-connection={jarvis.previewMode ? 'preview' : jarvis.connectionStatus}
        className="hud-backdrop relative min-h-[100svh] lg:h-[100svh] w-full overflow-x-hidden lg:overflow-hidden flex flex-col justify-between text-[#FEF7EB]"
      >
        {/* Top Status & Health Bar */}
        <AnimatePresence>
          {!orbFullscreen && (
            <TopStatusBar
              state={jarvis.state}
              connectionStatus={jarvis.connectionStatus}
              previewMode={jarvis.previewMode}
              health={jarvis.health}
              detailsOpen={detailsOpen}
              inspectorCount={inspectorCount}
              onToggleDetails={() => setDetailsOpen((v) => !v)}
              onOpenPermissions={() => setPermissionsOpen(true)}
              onEnterFullscreen={enterOrbFullscreen}
              onReconnect={jarvis.reconnectNow}
            />
          )}
        </AnimatePresence>

        {/* Fullscreen Orb Exit Button */}
        <AnimatePresence>
          {orbFullscreen && (
            <motion.button
              key="exit-fullscreen-btn"
              type="button"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              onClick={exitOrbFullscreen}
              aria-label="Exit full screen orb mode"
              data-testid="exit-fullscreen-button"
              className="fixed top-5 right-5 z-50 inline-flex items-center gap-2 px-3.5 h-10 rounded-full border border-[rgba(251,191,36,0.34)] bg-[#0E0803]/70 backdrop-blur-md text-[#FDE68A] text-[12px] font-medium hover:bg-[rgba(245,158,11,0.22)] transition-all cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit Full Screen</span>
            </motion.button>
          )}
        </AnimatePresence>

        {/* Main Hero Stage */}
        <main
          className={`relative z-10 flex-1 w-full flex flex-col items-center justify-center px-3 sm:px-6 ${
            orbFullscreen ? 'gap-4' : 'gap-4 py-3 pb-6'
          }`}
        >
          {/* Module 2: 7-State Procedural Voice Orb */}
          <motion.div
            layout
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center justify-center"
          >
            <VoiceOrb
              state={jarvis.state}
              detail={jarvis.detail}
              onOrbClick={handleOrbClick}
              orbInteractive={
                jarvis.state === 'awaiting_approval' ||
                (jarvis.connected && jarvis.health.ears_ready)
              }
              fullscreen={orbFullscreen}
            />
          </motion.div>

          {/* Subtle state whisper in Full Screen Orb mode */}
          {orbFullscreen && (
            <p
              aria-live="polite"
              className="font-mono-hud text-[11.5px] tracking-[0.12em] text-[#FDE68A]/75 text-center"
            >
              {jarvis.detail || jarvis.state.toUpperCase()}
            </p>
          )}

          {/* Controls, Error Banner, Transcript & Offline Strip */}
          <AnimatePresence>
            {!orbFullscreen && (
              <motion.div
                key="hud-controls"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 12 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-[680px] flex flex-col items-center gap-3"
              >
                {/* Module 8: Dismissible Error Banner */}
                <AnimatePresence>
                  {jarvis.lastError && (
                    <motion.div
                      key="error-banner"
                      role="alert"
                      data-testid="error-banner"
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="w-full flex items-start justify-between gap-2.5 rounded-2xl border border-[rgba(239,68,68,0.48)] bg-[rgba(239,68,68,0.12)] backdrop-blur-md px-4 py-2.5 text-[12.5px] text-[#FECACA]"
                    >
                      <span className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                        <span className="break-words leading-snug">{jarvis.lastError}</span>
                      </span>
                      <button
                        type="button"
                        onClick={jarvis.dismissError}
                        aria-label="Dismiss error banner"
                        data-testid="dismiss-error-button"
                        className="inline-flex items-center gap-1 px-2 h-6 rounded-full border border-[rgba(239,68,68,0.35)] text-[11px] font-medium text-[#FEE2E2] hover:bg-[rgba(239,68,68,0.2)] transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                        <span>Dismiss</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Module 1: Honest Offline / Reconnecting strip with Retry & optional Interactive Preview */}
                {!jarvis.connected && !jarvis.previewMode && (
                  <div
                    data-testid="offline-strip"
                    className="w-full flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[rgba(251,191,36,0.22)] bg-[#120A03]/85 px-4 py-2 text-[12px] text-[#D6C3A8]"
                  >
                    <span className="min-w-0 truncate">
                      {jarvis.connectionStatus === 'connecting'
                        ? 'Connecting to local backend (ws://127.0.0.1:8000/ws)…'
                        : jarvis.connectionStatus === 'reconnecting'
                          ? 'Backend unreachable — retrying automatically with backoff…'
                          : 'Backend offline. Start server.py or try preview mode.'}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={jarvis.reconnectNow}
                        data-testid="retry-connect-button"
                        className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full border border-[rgba(251,191,36,0.28)] text-[#FDE68A] hover:bg-[rgba(245,158,11,0.16)] text-[11px] font-medium cursor-pointer transition-colors"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                      <button
                        type="button"
                        onClick={jarvis.enterPreviewMode}
                        data-testid="enter-preview-button"
                        className="inline-flex items-center px-3 h-7 rounded-full bg-[rgba(245,158,11,0.2)] border border-[rgba(251,191,36,0.45)] text-[#FEF3C7] hover:bg-[rgba(245,158,11,0.3)] text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                      >
                        Try Preview
                      </button>
                    </div>
                  </div>
                )}

                {/* Module 3: Command Input & Controls Bar */}
                <form
                  onSubmit={handleFormSubmit}
                  className="w-full rounded-3xl border border-[rgba(251,191,36,0.28)] bg-[#120A03]/85 backdrop-blur-md shadow-[0_14px_40px_rgba(0,0,0,0.6),0_0_32px_rgba(245,158,11,0.08)] focus-within:border-[rgba(251,191,36,0.6)] transition-colors p-2 flex flex-col gap-2"
                >
                  <div className="flex items-end gap-2">
                    <label htmlFor="jarvis-command-input" className="sr-only">
                      Type a command for JARVIS
                    </label>
                    <textarea
                      ref={textareaRef}
                      id="jarvis-command-input"
                      rows={1}
                      value={input}
                      disabled={!jarvis.connected || jarvis.state !== 'idle'}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder={
                        !jarvis.connected
                          ? 'Waiting for backend connection…'
                          : jarvis.state !== 'idle'
                            ? `JARVIS is ${jarvis.state.replace('_', ' ')}…`
                            : 'Ask JARVIS or type a command… (Shift+Enter for new line)'
                      }
                      className="flex-1 min-w-0 bg-transparent px-3 py-2 text-[#FEF7EB] placeholder:text-[#8F7A60] text-[14px] leading-snug resize-none focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!canSend}
                      aria-label="Send command"
                      data-testid="send-command-button"
                      className="h-10 px-4 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-[#060402] font-semibold text-[13px] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-all duration-150 hover:brightness-110 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>

                  {/* Secondary Controls Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-1 border-t border-[rgba(251,191,36,0.12)]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={includeScreen}
                        onClick={() => setIncludeScreen((v) => !v)}
                        data-testid="toggle-screen-button"
                        title="Attach a live monitor screenshot to the next command"
                        className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          includeScreen
                            ? 'border-[rgba(251,191,36,0.58)] bg-[rgba(245,158,11,0.2)] text-[#FEF3C7]'
                            : 'border-[rgba(251,191,36,0.16)] bg-transparent text-[#B8A58C] hover:text-[#FEF7EB] hover:border-[rgba(251,191,36,0.38)]'
                        }`}
                      >
                        {includeScreen ? (
                          <Eye className="w-3.5 h-3.5 text-[#FBBF24]" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        <span>Attach Screen</span>
                      </button>

                      <button
                        type="button"
                        disabled={!micAvailable}
                        aria-pressed={jarvis.micEnabled}
                        onClick={() => jarvis.toggleMic(!jarvis.micEnabled)}
                        data-testid="toggle-mic-button"
                        title={
                          !jarvis.connected
                            ? 'Backend offline'
                            : !jarvis.health.ears_ready
                              ? 'Mic hardware unavailable (ears_ready: false)'
                              : jarvis.micEnabled
                                ? 'Disable wake-word listening'
                                : 'Enable “Hey Jarvis” wake-word listening'
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full border text-[11.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                          jarvis.micEnabled
                            ? 'border-[rgba(251,191,36,0.62)] bg-[rgba(245,158,11,0.24)] text-[#FEF3C7] cursor-pointer'
                            : micAvailable
                              ? 'border-[rgba(251,191,36,0.16)] bg-transparent text-[#B8A58C] hover:text-[#FEF7EB] hover:border-[rgba(251,191,36,0.38)] cursor-pointer'
                              : 'border-[rgba(148,163,184,0.18)] bg-transparent text-[#8F7A60]'
                        }`}
                      >
                        {jarvis.micEnabled ? (
                          <Mic className="w-3.5 h-3.5 text-[#FBBF24]" />
                        ) : (
                          <MicOff className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {!jarvis.health.ears_ready && jarvis.connected
                            ? 'Mic Unavailable'
                            : jarvis.micEnabled
                              ? 'Mic ON'
                              : 'Mic OFF'}
                        </span>
                      </button>

                      {showCancel && (
                        <button
                          type="button"
                          onClick={jarvis.cancelTurn}
                          data-testid="cancel-turn-button"
                          className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full border border-[rgba(239,68,68,0.48)] bg-[rgba(239,68,68,0.12)] text-[#FCA5A5] hover:bg-[rgba(239,68,68,0.22)] text-[11.5px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {hasHistory && (
                        <button
                          type="button"
                          onClick={jarvis.clearHistory}
                          data-testid="clear-log-button"
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full border border-[rgba(251,191,36,0.14)] text-[#B8A58C] hover:text-[#FEF7EB] hover:border-[rgba(251,191,36,0.38)] text-[11.5px] cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear Log</span>
                        </button>
                      )}
                      {jarvis.previewMode && (
                        <button
                          type="button"
                          onClick={jarvis.exitPreviewMode}
                          data-testid="exit-preview-button"
                          className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full border border-[rgba(251,191,36,0.38)] text-[#FDE68A] hover:bg-[rgba(245,158,11,0.18)] text-[11.5px] cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Reconnect Live</span>
                        </button>
                      )}
                    </div>
                  </div>
                </form>

                {/* Opt-in Preview quick test chips (only shown in Preview Mode) */}
                {jarvis.previewMode && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {PREVIEW_CHIPS.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        disabled={jarvis.state !== 'idle'}
                        onClick={() =>
                          submitCommand(chip.text, chip.label === 'Inspect Screen' || includeScreen)
                        }
                        className="inline-flex items-center px-3 h-8 rounded-full border border-[rgba(251,191,36,0.2)] bg-[#110A04]/70 text-[#D6C3A8] hover:border-[rgba(251,191,36,0.48)] hover:text-[#FEF7EB] text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Module 4: Compact Live Transcript Feed */}
                {jarvis.transcript.length > 0 && (
                  <div className="w-full rounded-2xl border border-[rgba(251,191,36,0.16)] bg-[#0E0803]/70 backdrop-blur-md p-2.5">
                    <TranscriptFeed items={jarvis.transcript} compact />
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Modules 4, 5 & 7: System Inspector Drawer */}
        <DetailsDrawer
          open={detailsOpen && !orbFullscreen}
          onClose={() => setDetailsOpen(false)}
          connectionStatus={jarvis.connectionStatus}
          previewMode={jarvis.previewMode}
          wsUrl={jarvis.wsUrl}
          health={jarvis.health}
          plan={jarvis.plan}
          toolResults={jarvis.toolResults}
          transcript={jarvis.transcript}
          activeTab={drawerTab}
          onChangeTab={setDrawerTab}
          mcpServers={jarvis.mcpServers}
          builtinCount={jarvis.builtinCount}
          onRefreshHealth={jarvis.refreshHealth}
          onReconnect={jarvis.reconnectNow}
        />

        {/* Module 6: Automatic Verbatim Approval Gate (60s fail-closed timer) */}
        <ApprovalGateCard
          approval={jarvis.pendingApproval}
          secondsLeft={jarvis.approvalSecondsLeft}
          onRespond={jarvis.respondApproval}
        />

        {/* Safety Policy & Shortcuts Modal */}
        <PermissionsModal
          open={permissionsOpen}
          onClose={() => setPermissionsOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
