import {
  Layers,
  Maximize2,
  Mic,
  MicOff,
  RefreshCw,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  type BackendHealth,
  type ConnectionStatus,
  type JarvisState,
  getJarvisStateMeta,
} from '../lib/jarvisProtocol';

interface TopStatusBarProps {
  state: JarvisState;
  connectionStatus: ConnectionStatus;
  previewMode: boolean;
  health: BackendHealth;
  detailsOpen: boolean;
  inspectorCount: number;
  onToggleDetails: () => void;
  onOpenPermissions: () => void;
  onEnterFullscreen: () => void;
  onReconnect: () => void;
}

function getConnectionMeta(status: ConnectionStatus, previewMode: boolean) {
  if (previewMode) {
    return { label: 'PREVIEW', color: '#FBBF24', title: 'Offline interactive preview active' };
  }
  switch (status) {
    case 'online':
      return { label: 'ONLINE', color: '#2DD4BF', title: 'Connected to backend WebSocket' };
    case 'connecting':
      return { label: 'CONNECTING', color: '#FCD34D', title: 'Connecting to backend WebSocket…' };
    case 'reconnecting':
      return { label: 'RECONNECTING', color: '#FB923C', title: 'Connection lost — retrying with backoff' };
    case 'offline':
    default:
      return { label: 'OFFLINE', color: '#EF4444', title: 'Backend offline — click to retry' };
  }
}

export function TopStatusBar({
  state,
  connectionStatus,
  previewMode,
  health,
  detailsOpen,
  inspectorCount,
  onToggleDetails,
  onOpenPermissions,
  onEnterFullscreen,
  onReconnect,
}: TopStatusBarProps) {
  const meta = getJarvisStateMeta(state);
  const conn = getConnectionMeta(connectionStatus, previewMode);

  return (
    <motion.header
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="relative z-20 h-[60px] w-full shrink-0"
    >
      <div className="max-w-[1440px] mx-auto h-full px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Golden arc logo + wordmark + connection state */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle
                cx="12"
                cy="12"
                r="9.5"
                stroke="#F59E0B"
                strokeOpacity="0.28"
                strokeWidth="1.4"
              />
              <path
                d="M12 2.5A9.5 9.5 0 0 1 20.6 8"
                stroke="#FBBF24"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M20.8 14.8A9.5 9.5 0 0 1 9.5 21.1"
                stroke="#F97316"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <path
                d="M4.2 17.5A9.5 9.5 0 0 1 5.6 5.1"
                stroke="#FBBF24"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="2.8" fill="#FEF3C7" />
            </svg>
            <span className="font-display font-semibold text-[#FEF7EB] tracking-[0.2em] text-[14px] sm:text-[15px] whitespace-nowrap">
              JARVIS
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!previewMode && connectionStatus !== 'online') onReconnect();
            }}
            title={conn.title}
            data-testid="connection-status-badge"
            data-connection-status={previewMode ? 'preview' : connectionStatus}
            className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full border bg-[#0F0904]/80 font-mono-hud text-[11px] tracking-[0.04em] whitespace-nowrap shrink-0 transition-colors ${
              !previewMode && connectionStatus === 'offline'
                ? 'border-[rgba(239,68,68,0.45)] text-[#FCA5A5] hover:bg-[rgba(239,68,68,0.14)] cursor-pointer'
                : previewMode
                  ? 'border-[rgba(251,191,36,0.45)] text-[#FDE68A] cursor-default'
                  : 'border-[rgba(251,191,36,0.18)] text-[#E2D4C0] cursor-default'
            }`}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: conn.color, boxShadow: `0 0 8px ${conn.color}` }}
            />
            <span>{conn.label}</span>
            {!previewMode && connectionStatus === 'offline' && (
              <RefreshCw className="w-3 h-3 shrink-0" />
            )}
          </button>
        </div>

        {/* Center: Live 7-state indicator */}
        <div
          aria-live="polite"
          data-testid="active-state-pill"
          className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full border border-[rgba(251,191,36,0.18)] bg-[#0F0904]/75 whitespace-nowrap shrink-0"
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: meta.color, boxShadow: `0 0 10px ${meta.color}` }}
          />
          <span className="font-mono-hud text-[11px] tracking-[0.06em] text-[#FDE68A]/90">
            {meta.label}
          </span>
        </div>

        {/* Right: Hardware readiness + essential controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 mr-1">
            <span
              data-testid="health-mic-badge"
              title={health.ears_ready ? 'Mic / Wake-word hardware ready' : 'Mic unavailable (text-only)'}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-full border font-mono-hud text-[11px] whitespace-nowrap ${
                health.ears_ready
                  ? 'border-[rgba(251,191,36,0.3)] bg-[rgba(245,158,11,0.1)] text-[#FDE68A]'
                  : 'border-[rgba(148,163,184,0.2)] bg-[#0F0904]/60 text-[#8F7A60]'
              }`}
            >
              {health.ears_ready ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
              <span>{health.ears_ready ? 'Mic' : 'No Mic'}</span>
            </span>

            <span
              data-testid="health-voice-badge"
              title={health.voice_ready ? 'Kokoro TTS voice ready' : 'Voice unavailable (text-only)'}
              className={`inline-flex items-center gap-1 px-2 h-7 rounded-full border font-mono-hud text-[11px] whitespace-nowrap ${
                health.voice_ready
                  ? 'border-[rgba(251,191,36,0.3)] bg-[rgba(245,158,11,0.1)] text-[#FDE68A]'
                  : 'border-[rgba(148,163,184,0.2)] bg-[#0F0904]/60 text-[#8F7A60]'
              }`}
            >
              {health.voice_ready ? (
                <Volume2 className="w-3 h-3" />
              ) : (
                <VolumeX className="w-3 h-3" />
              )}
              <span>{health.voice_ready ? 'Voice' : 'Text'}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onEnterFullscreen}
            aria-label="Enter full screen orb mode"
            title="Full Screen Orb (F)"
            data-testid="fullscreen-orb-button"
            className="inline-flex items-center justify-center sm:gap-1.5 w-9 sm:w-auto sm:px-3 h-9 rounded-full border border-[rgba(251,191,36,0.32)] bg-[rgba(245,158,11,0.12)] text-[#FDE68A] text-[12px] font-medium hover:bg-[rgba(245,158,11,0.22)] hover:border-[rgba(251,191,36,0.58)] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">Full Screen</span>
          </button>

          <button
            type="button"
            onClick={onToggleDetails}
            aria-expanded={detailsOpen}
            aria-label="Toggle pipeline, JSON inspector, and MCP drawer"
            title="Pipeline, JSON & MCP Hands"
            data-testid="details-drawer-button"
            className={`relative inline-flex items-center justify-center w-9 h-9 rounded-full border transition-all duration-150 cursor-pointer shrink-0 ${
              detailsOpen
                ? 'border-[rgba(251,191,36,0.6)] bg-[rgba(245,158,11,0.2)] text-[#FEF3C7]'
                : 'border-[rgba(251,191,36,0.18)] bg-[#110B05]/70 text-[#B8A58C] hover:text-[#FEF7EB] hover:border-[rgba(251,191,36,0.4)]'
            }`}
          >
            <Layers className="w-4 h-4" />
            {inspectorCount > 0 && !detailsOpen && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#F59E0B] text-[#060402] font-mono-hud text-[10px] font-semibold flex items-center justify-center">
                {Math.min(99, inspectorCount)}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenPermissions}
            aria-label="Open safety permissions modal"
            title="Safety & Risk Levels"
            className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[rgba(251,191,36,0.18)] bg-[#110B05]/70 text-[#B8A58C] hover:text-[#FBBF24] hover:border-[rgba(251,191,36,0.4)] transition-all duration-150 cursor-pointer shrink-0"
          >
            <ShieldAlert className="w-4 h-4" />
          </button>
        </div>
      </div>
    </motion.header>
  );
}
