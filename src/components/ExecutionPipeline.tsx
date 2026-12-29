import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Play,
  ShieldAlert,
  Terminal,
  XCircle,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  type BrainPlan,
  type ToolResult,
  formatClockTime,
  getRiskBadgeStyle,
} from '../lib/jarvisProtocol';

export type PipelineTab = 'pipeline' | 'json';

interface ExecutionPipelineProps {
  plan: BrainPlan | null;
  toolResults: ToolResult[];
  activeTab: PipelineTab;
  onChangeTab: (tab: PipelineTab) => void;
}

function ResultIcon({ status }: { status: ToolResult['status'] }) {
  switch (status) {
    case 'ok':
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />;
    case 'cancelled':
      return <ShieldAlert className="w-3.5 h-3.5 text-[#F97316] shrink-0" />;
    case 'error':
    default:
      return <XCircle className="w-3.5 h-3.5 text-[#EF4444] shrink-0" />;
  }
}

export function ExecutionPipeline({
  plan,
  toolResults,
  activeTab,
  onChangeTab,
}: ExecutionPipelineProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(plan, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be restricted in sandboxed iframes
    }
  };

  const riskStyle = getRiskBadgeStyle(plan?.risk_level ?? 'low');

  // Group results by tool name for clean step matching
  const resultsByTool = new Map<string, ToolResult[]>();
  for (const res of toolResults) {
    const bucket = resultsByTool.get(res.tool) ?? [];
    bucket.push(res);
    resultsByTool.set(res.tool, bucket);
  }

  return (
    <div className="flex flex-col gap-3 min-h-0 flex-1">
      <div className="flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-[#FEF7EB] text-[15px] tracking-tight">
            Execution Inspector
          </h3>
          <p className="text-[#B8A58C] text-[12px] truncate mt-0.5">
            {plan ? (
              <>
                Intent: <span className="text-[#FDE68A] font-mono-hud">{plan.intent}</span>
              </>
            ) : (
              'Awaiting BrainPlan from backend'
            )}
          </p>
        </div>

        {plan && (
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              data-testid="plan-risk-badge"
              className="font-mono-hud text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border uppercase whitespace-nowrap"
              style={{
                color: riskStyle.color,
                borderColor: riskStyle.border,
                backgroundColor: riskStyle.bg,
              }}
            >
              {plan.risk_level} risk
            </span>
          </div>
        )}
      </div>

      {/* Tabs: Execution Pipeline | Planner JSON */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Execution inspector tabs"
          className="inline-flex items-center gap-0.5 p-1 rounded-xl border border-[rgba(251,191,36,0.18)] bg-[#0E0803]/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pipeline'}
            data-testid="tab-pipeline"
            onClick={() => {
              setCopied(false);
              onChangeTab('pipeline');
            }}
            className={`relative px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'pipeline'
                ? 'text-[#FEF3C7]'
                : 'text-[#B8A58C] hover:text-[#FEF7EB]'
            }`}
          >
            {activeTab === 'pipeline' && (
              <motion.span
                layoutId="inspector-active-tab"
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-lg bg-[rgba(245,158,11,0.2)] border border-[rgba(251,191,36,0.42)]"
              />
            )}
            <Play className="w-3 h-3 relative z-10" />
            <span className="relative z-10">Execution Pipeline</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'json'}
            data-testid="tab-json"
            onClick={() => onChangeTab('json')}
            className={`relative px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'json'
                ? 'text-[#FEF3C7]'
                : 'text-[#B8A58C] hover:text-[#FEF7EB]'
            }`}
          >
            {activeTab === 'json' && (
              <motion.span
                layoutId="inspector-active-tab"
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 rounded-lg bg-[rgba(245,158,11,0.2)] border border-[rgba(251,191,36,0.42)]"
              />
            )}
            <Terminal className="w-3 h-3 relative z-10" />
            <span className="relative z-10">Planner JSON</span>
          </button>
        </div>

        {activeTab === 'json' && (
          <button
            type="button"
            disabled={!plan}
            onClick={handleCopy}
            data-testid="copy-json-button"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[rgba(251,191,36,0.22)] bg-[#110A04]/80 text-[#FDE68A] hover:border-[rgba(251,191,36,0.5)] text-[11.5px] cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-[#2DD4BF]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy JSON</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-y-auto hud-scroll pr-1">
        {activeTab === 'pipeline' ? (
          <div className="space-y-4">
            {/* Planned Steps */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-mono-hud text-[11px] uppercase tracking-[0.06em] text-[#B8A58C]">
                  Planned Steps ({plan?.steps.length ?? 0})
                </h4>
                {plan?.needs_approval && (
                  <span className="font-mono-hud text-[10.5px] text-[#FDBA74]">
                    Approval gated
                  </span>
                )}
              </div>

              {!plan || plan.steps.length === 0 ? (
                <div className="rounded-2xl border border-[rgba(251,191,36,0.12)] bg-[#0A0602]/75 px-3.5 py-4 text-center">
                  <p className="text-[#B8A58C] text-[12px]">
                    No planned steps yet — send a command to inspect the BrainPlan.
                  </p>
                </div>
              ) : (
                <ol className="space-y-2" data-testid="planned-steps-list">
                  {plan.steps.map((step, i) => {
                    const matched = resultsByTool.get(step.tool)?.[0];
                    return (
                      <li
                        key={`${step.tool}-${i}`}
                        className="rounded-2xl border border-[rgba(251,191,36,0.2)] bg-[#0D0803]/85 px-3.5 py-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-hud text-[12px] font-medium text-[#FEF3C7] truncate">
                            {i + 1}. {step.tool}
                          </span>
                          {matched && (
                            <span className="inline-flex items-center gap-1 font-mono-hud text-[10.5px] uppercase shrink-0 text-[#D6C3A8]">
                              <ResultIcon status={matched.status} />
                              {matched.status}
                            </span>
                          )}
                        </div>
                        <p className="font-mono-hud text-[11px] text-[#FBBF24]/90 break-words">
                          → {step.target}
                        </p>
                        <p className="text-[#D6C3A8] text-[12px] leading-snug break-words">
                          {step.description}
                        </p>
                        {matched && (
                          <pre className="mt-1.5 rounded-xl border border-[rgba(251,191,36,0.12)] bg-[#070402] px-2.5 py-2 font-mono-hud text-[11px] text-[#E2D4C0] whitespace-pre-wrap break-words max-h-[120px] overflow-y-auto hud-scroll">
                            {matched.output}
                          </pre>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {/* Full Tool Results History (strictly plain text) */}
            <div className="space-y-2">
              <h4 className="font-mono-hud text-[11px] uppercase tracking-[0.06em] text-[#B8A58C]">
                Tool Results ({toolResults.length})
              </h4>

              {toolResults.length === 0 ? (
                <div className="rounded-2xl border border-[rgba(251,191,36,0.12)] bg-[#0A0602]/75 px-3.5 py-4 text-center">
                  <p className="text-[#B8A58C] text-[12px]">
                    Executed tool outputs will appear here as plain text.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2" data-testid="tool-results-list">
                  {toolResults.map((res, idx) => (
                    <li
                      key={`${res.ts}-${res.tool}-${idx}`}
                      className={`rounded-2xl border px-3.5 py-2.5 space-y-1 ${
                        res.status === 'error'
                          ? 'border-[rgba(239,68,68,0.4)] bg-[rgba(239,68,68,0.08)]'
                          : res.status === 'cancelled'
                            ? 'border-[rgba(249,115,22,0.38)] bg-[rgba(249,115,22,0.08)]'
                            : 'border-[rgba(45,212,191,0.28)] bg-[rgba(15,23,20,0.4)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono-hud text-[11.5px] font-medium text-[#FEF7EB] min-w-0 truncate">
                          <ResultIcon status={res.status} />
                          <span className="truncate">{res.tool || 'tool'}</span>
                        </span>
                        <span className="font-mono-hud text-[10.5px] text-[#8F7A60] shrink-0 uppercase">
                          {res.status} · {formatClockTime(res.ts)}
                        </span>
                      </div>
                      <pre className="font-mono-hud text-[11px] leading-relaxed text-[#E2D4C0] whitespace-pre-wrap break-words">
                        {res.output}
                      </pre>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[rgba(251,191,36,0.18)] bg-[#0A0602]/90 p-3.5 min-h-[200px]">
            {plan ? (
              <pre
                data-testid="planner-json-view"
                className="font-mono-hud text-[11.5px] leading-relaxed whitespace-pre-wrap break-words text-[#FDE68A]/90"
              >
                {JSON.stringify(plan, null, 2)}
              </pre>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
                <Terminal className="w-6 h-6 text-[#F59E0B]/60 mb-2.5" />
                <p className="text-[#FEF7EB] hud-text-sm font-medium mb-1">
                  No plan yet.
                </p>
                <p className="text-[#B8A58C] hud-text-xs max-w-[26ch]">
                  Run a command to inspect the exact BrainPlan JSON payload.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
