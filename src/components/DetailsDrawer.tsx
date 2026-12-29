import { AnimatePresence, motion } from 'framer-motion';
import { Mic, MicOff, RefreshCw, Volume2, VolumeX, X } from 'lucide-react';
import type {
  BackendHealth,
  BrainPlan,
  ConnectionStatus,
  McpServerStatus,
  ToolResult,
  TranscriptItem,
} from '../lib/jarvisProtocol';
import { ExecutionPipeline, type PipelineTab } from './ExecutionPipeline';
import { McpHandsStrip } from './McpHandsStrip';
import { TranscriptFeed } from './TranscriptFeed';

interface DetailsDrawerProps {
  open: boolean;
  onClose: () => void;
  connectionStatus: ConnectionStatus;
  previewMode: boolean;
  wsUrl: string;
  health: BackendHealth;
  plan: BrainPlan | null;
  toolResults: ToolResult[];
  transcript: TranscriptItem[];
  activeTab: PipelineTab | 'transcript';
  onChangeTab: (tab: PipelineTab | 'transcript') => void;
  mcpServers: McpServerStatus[];
  builtinCount: number;
  onRefreshHealth: () => void;
  onReconnect: () => void;
}

export function DetailsDrawer({
  open,
  onClose,
  connectionStatus,
  previewMode,
  wsUrl,
  health,
  plan,
  toolResults,
  transcript,
  activeTab,
  onChangeTab,
  mcpServers,
  builtinCount,
  onRefreshHealth,
  onReconnect,
}: DetailsDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="details-drawer-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-30 flex justify-end"
        >
          <div
            onClick={onClose}
            className="absolute inset-0 bg-[#040201]/55 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="false"
            aria-label="Execution Pipeline, Planner JSON, Transcript, and MCP Controls"
            data-testid="details-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="liquid-glass relative z-10 w-full max-w-[440px] h-full border-y-0 border-r-0 rounded-none sm:rounded-l-3xl p-5 flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-3 shrink-0 pb-2 border-b border-[rgba(251,191,36,0.14)]">
              <div className="min-w-0">
                <h2 className="font-display font-semibold text-[#FEF7EB] text-[16px] tracking-tight">
                  System Inspector
                </h2>
                <p className="font-mono-hud text-[10.5px] text-[#8F7A60] truncate">
                  {previewMode ? 'Offline interactive preview' : wsUrl}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close system inspector drawer"
                className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[rgba(251,191,36,0.2)] text-[#B8A58C] hover:text-[#FEF7EB] hover:border-[rgba(251,191,36,0.5)] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Hardware & connection health summary */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[rgba(251,191,36,0.16)] bg-[#0C0703]/80 px-3 py-2 shrink-0 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-2.5 font-mono-hud">
                <span className="inline-flex items-center gap-1 text-[#FDE68A]">
                  {health.ears_ready ? (
                    <Mic className="w-3 h-3 text-[#2DD4BF]" />
                  ) : (
                    <MicOff className="w-3 h-3 text-[#8F7A60]" />
                  )}
                  <span>ears: {health.ears_ready ? 'ready' : 'off'}</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[#FDE68A]">
                  {health.voice_ready ? (
                    <Volume2 className="w-3 h-3 text-[#2DD4BF]" />
                  ) : (
                    <VolumeX className="w-3 h-3 text-[#8F7A60]" />
                  )}
                  <span>voice: {health.voice_ready ? 'ready' : 'text-only'}</span>
                </span>
              </div>

              {!previewMode && (
                <button
                  type="button"
                  onClick={connectionStatus === 'online' ? onRefreshHealth : onReconnect}
                  className="inline-flex items-center gap-1 font-mono-hud text-[11px] text-[#FBBF24] hover:text-[#FEF3C7] transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{connectionStatus === 'online' ? 'Refresh' : 'Retry'}</span>
                </button>
              )}
            </div>

            {/* Switch between Execution Inspector and Full Transcript */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onChangeTab(activeTab === 'transcript' ? 'pipeline' : activeTab)}
                className={`px-3 h-7 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer ${
                  activeTab !== 'transcript'
                    ? 'border-[rgba(251,191,36,0.5)] bg-[rgba(245,158,11,0.18)] text-[#FEF3C7]'
                    : 'border-[rgba(251,191,36,0.16)] bg-transparent text-[#B8A58C] hover:text-[#FEF7EB]'
                }`}
              >
                Pipeline &amp; JSON
              </button>
              <button
                type="button"
                onClick={() => onChangeTab('transcript')}
                data-testid="drawer-tab-transcript"
                className={`px-3 h-7 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer ${
                  activeTab === 'transcript'
                    ? 'border-[rgba(251,191,36,0.5)] bg-[rgba(245,158,11,0.18)] text-[#FEF3C7]'
                    : 'border-[rgba(251,191,36,0.16)] bg-transparent text-[#B8A58C] hover:text-[#FEF7EB]'
                }`}
              >
                Transcript ({transcript.length})
              </button>
            </div>

            {activeTab === 'transcript' ? (
              <div className="flex-1 min-h-0 flex flex-col">
                <TranscriptFeed items={transcript} />
              </div>
            ) : (
              <ExecutionPipeline
                plan={plan}
                toolResults={toolResults}
                activeTab={activeTab}
                onChangeTab={onChangeTab}
              />
            )}

            <McpHandsStrip servers={mcpServers} builtinCount={builtinCount} />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
