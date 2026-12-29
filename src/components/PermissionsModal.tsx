import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Keyboard, Lock, ShieldAlert, X } from 'lucide-react';

interface PermissionsModalProps {
  open: boolean;
  onClose: () => void;
}

const RISK_LEVELS = [
  {
    id: 'low',
    name: 'Low Risk — Built-In & Read-Only',
    color: '#FBBF24',
    bg: 'rgba(251, 191, 36, 0.08)',
    border: 'rgba(251, 191, 36, 0.34)',
    icon: CheckCircle2,
    summary:
      'Safe queries, chat responses, and read-only tools execute automatically and stream straight to the Execution Pipeline.',
  },
  {
    id: 'medium',
    name: 'Medium Risk — Approval Gate (60s)',
    color: '#F97316',
    bg: 'rgba(249, 115, 22, 0.09)',
    border: 'rgba(249, 115, 22, 0.42)',
    icon: ShieldAlert,
    summary:
      'Actions with external effects pause automatically and display exact tool, target, description, and arguments. Unanswered requests auto-deny after 60 seconds.',
  },
  {
    id: 'high',
    name: 'High Risk — Fail-Closed Confirmation',
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.08)',
    border: 'rgba(239, 68, 68, 0.38)',
    icon: Lock,
    summary:
      'Destructive or irreversible operations require explicit human approval, double-click protection, and can be rejected immediately with Escape.',
  },
];

export function PermissionsModal({ open, onClose }: PermissionsModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="permissions-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={onClose}
            className="absolute inset-0 bg-[#040201]/80 backdrop-blur-sm"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="permissions-modal-title"
            data-testid="permissions-modal"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="liquid-glass relative z-10 w-full max-w-[540px] max-h-[88svh] rounded-3xl p-5 sm:p-6 flex flex-col gap-4 overflow-y-auto hud-scroll"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="permissions-modal-title"
                  className="font-display font-semibold text-[#FEF7EB] text-[19px] tracking-tight"
                >
                  Safety &amp; Approval Policy
                </h2>
                <p className="text-[#B8A58C] text-[13px] mt-0.5">
                  Fail-closed controls enforced between the planner and tool execution.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close permissions modal"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full border border-[rgba(251,191,36,0.22)] text-[#B8A58C] hover:text-[#FEF7EB] hover:border-[rgba(251,191,36,0.5)] transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {RISK_LEVELS.map((level) => {
                const Icon = level.icon;
                return (
                  <div
                    key={level.id}
                    className="rounded-2xl border p-3.5 space-y-1.5"
                    style={{
                      backgroundColor: level.bg,
                      borderColor: level.border,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 shrink-0" style={{ color: level.color }} />
                      <h3
                        className="font-display font-semibold text-[14px]"
                        style={{ color: level.color }}
                      >
                        {level.name}
                      </h3>
                    </div>
                    <p className="text-[#FEF7EB]/90 text-[12.5px] leading-relaxed">
                      {level.summary}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[rgba(251,191,36,0.16)] bg-[#0A0602]/80 px-4 py-3 space-y-1.5">
              <div className="flex items-center gap-2 text-[#FDE68A] text-[12.5px] font-medium">
                <Keyboard className="w-3.5 h-3.5 text-[#FBBF24]" />
                <span>Keyboard Shortcuts</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono-hud text-[11px] text-[#B8A58C]">
                <span>Enter — Send command</span>
                <span>Shift+Enter — New line</span>
                <span>Esc — Reject / close</span>
                <span>F — Full screen orb</span>
              </div>
            </div>

            <div className="flex items-center justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-5 rounded-full bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-[#060402] font-semibold text-[13px] hover:brightness-110 transition-all cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
