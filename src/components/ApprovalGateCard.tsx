import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clock, ShieldAlert, XCircle } from 'lucide-react';
import {
  APPROVAL_TIMEOUT_MS,
  type ApprovalRequest,
  getRiskBadgeStyle,
} from '../lib/jarvisProtocol';

interface ApprovalGateCardProps {
  approval: ApprovalRequest | null;
  secondsLeft: number;
  onRespond: (requestId: string, approved: boolean) => void;
}

export function ApprovalGateCard({
  approval,
  secondsLeft,
  onRespond,
}: ApprovalGateCardProps) {
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  useEffect(() => {
    setSubmittingId(null);
  }, [approval?.request_id]);

  const handleDecision = (approved: boolean) => {
    if (!approval || submittingId === approval.request_id) return;
    setSubmittingId(approval.request_id);
    onRespond(approval.request_id, approved);
  };

  const isLocked =
    !approval || submittingId === approval.request_id || secondsLeft <= 0;
  const riskStyle = getRiskBadgeStyle(approval?.risk_level ?? 'medium');
  const maxSeconds = Math.round(APPROVAL_TIMEOUT_MS / 1000);
  const pct = approval ? Math.max(0, Math.min(100, (secondsLeft / maxSeconds) * 100)) : 0;
  const hasArgs = Boolean(
    approval?.step.args && Object.keys(approval.step.args).length > 0
  );

  return (
    <AnimatePresence>
      {approval && (
        <motion.div
          key="approval-gate-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6 bg-[#050301]/78 backdrop-blur-sm"
        >
          <motion.section
            key={approval.request_id}
            role="dialog"
            aria-modal="true"
            aria-label="Approval required before execution"
            data-testid="approval-gate-card"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`liquid-glass w-full max-w-[540px] rounded-3xl p-5 sm:p-6 flex flex-col gap-4 max-h-[90svh] overflow-y-auto hud-scroll ${
              approval.risk_level === 'high' ? 'liquid-glass-danger' : 'liquid-glass-amber'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                {approval.risk_level === 'high' ? (
                  <XCircle className="w-5 h-5 text-[#EF4444] shrink-0" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-[#F97316] shrink-0" />
                )}
                <h2 className="font-display font-semibold text-[#FEF7EB] text-[18px] tracking-tight truncate">
                  Preview &amp; Approval Gate
                </h2>
              </div>
              <span
                data-testid="approval-risk-badge"
                className="font-mono-hud text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 uppercase"
                style={{
                  color: riskStyle.color,
                  borderColor: riskStyle.border,
                  backgroundColor: riskStyle.bg,
                }}
              >
                {approval.risk_level} risk
              </span>
            </div>

            {/* 60-second fail-closed countdown bar */}
            <div className="space-y-1.5 rounded-xl border border-[rgba(251,191,36,0.22)] bg-[#0C0703]/85 px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 text-[#FDE68A] font-medium">
                  <Clock className="w-3.5 h-3.5 text-[#FBBF24] shrink-0" />
                  <span>Fail-closed safety timer</span>
                </span>
                <span
                  data-testid="approval-countdown"
                  className="font-mono-hud text-[12px] font-semibold"
                  style={{ color: secondsLeft <= 10 ? '#FCA5A5' : '#FBBF24' }}
                >
                  Auto-denies in {secondsLeft}s
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[rgba(251,191,36,0.14)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: secondsLeft <= 10 ? '#EF4444' : '#F59E0B',
                  }}
                />
              </div>
            </div>

            {/* Verbatim backend step preview */}
            <dl className="space-y-2.5 text-[13px]">
              <div className="rounded-xl border border-[rgba(251,191,36,0.16)] bg-[#0A0602]/85 px-3.5 py-2.5">
                <dt className="font-mono-hud text-[10.5px] uppercase tracking-[0.06em] text-[#8F7A60] mb-0.5">
                  Tool
                </dt>
                <dd
                  data-testid="approval-tool"
                  className="font-mono-hud text-[#FEF3C7] break-words"
                >
                  {approval.step.tool}
                </dd>
              </div>

              <div className="rounded-xl border border-[rgba(251,191,36,0.16)] bg-[#0A0602]/85 px-3.5 py-2.5">
                <dt className="font-mono-hud text-[10.5px] uppercase tracking-[0.06em] text-[#8F7A60] mb-0.5">
                  Target
                </dt>
                <dd
                  data-testid="approval-target"
                  className="font-mono-hud text-[#FDE68A] break-words"
                >
                  {approval.step.target}
                </dd>
              </div>

              <div className="rounded-xl border border-[rgba(251,191,36,0.16)] bg-[#0A0602]/85 px-3.5 py-2.5">
                <dt className="font-mono-hud text-[10.5px] uppercase tracking-[0.06em] text-[#8F7A60] mb-0.5">
                  Action Description
                </dt>
                <dd
                  data-testid="approval-description"
                  className="text-[#FEF7EB]/95 leading-relaxed whitespace-pre-wrap break-words"
                >
                  {approval.step.description}
                </dd>
              </div>

              {hasArgs && (
                <div className="rounded-xl border border-[rgba(251,191,36,0.16)] bg-[#0A0602]/85 px-3.5 py-2.5">
                  <dt className="font-mono-hud text-[10.5px] uppercase tracking-[0.06em] text-[#8F7A60] mb-1">
                    Arguments (JSON)
                  </dt>
                  <dd>
                    <pre
                      data-testid="approval-args"
                      className="font-mono-hud text-[11.5px] leading-relaxed text-[#FDE68A]/90 whitespace-pre-wrap break-words max-h-[160px] overflow-y-auto hud-scroll"
                    >
                      {JSON.stringify(approval.step.args, null, 2)}
                    </pre>
                  </dd>
                </div>
              )}
            </dl>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={isLocked}
                onClick={() => handleDecision(true)}
                data-testid="approve-button"
                className="min-h-[46px] px-4 rounded-xl bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-[#060402] font-display font-semibold text-[14px] hover:brightness-110 transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Approve
              </button>
              <button
                type="button"
                disabled={!approval || submittingId === approval.request_id}
                onClick={() => handleDecision(false)}
                data-testid="reject-button"
                className="min-h-[46px] px-4 rounded-xl border border-[rgba(251,191,36,0.3)] bg-transparent text-[#FDE68A] font-medium text-[14px] hover:border-[#EF4444] hover:text-[#FCA5A5] transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                Reject <span className="font-mono-hud text-[11px] opacity-70">(Esc)</span>
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
