export type AssistantState =
  | 'IDLE'
  | 'LISTENING'
  | 'PLANNING'
  | 'EXECUTING'
  | 'APPROVAL_REQUIRED';

export type SafetyZone = 'GREEN' | 'YELLOW' | 'RED';

export type StepStatus =
  | 'pending'
  | 'active'
  | 'completed'
  | 'awaiting_approval'
  | 'blocked'
  | 'cancelled';

export interface PlannerStep {
  step: number;
  action: string;
  target: string;
  zone: SafetyZone;
  needs_user_approval: boolean;
  mcp: string;
  detail: string;
}

export interface ExecutionStage {
  id: string;
  index: number;
  label: string;
  subsystem: string;
  summary: string;
  durationMs: number;
  zone: SafetyZone;
  status: StepStatus;
}

export interface ApprovalDraft {
  id: string;
  type: 'email';
  to: string;
  subject: string;
  body: string;
  warning: string;
  approvedReply: string;
  cancelledReply: string;
}

export interface OutputArtifact {
  title: string;
  kind: 'prompt' | 'summary' | 'action';
  content: string;
}

export interface CommandPlan {
  id: string;
  title: string;
  transcript: string;
  plannerSteps: PlannerStep[];
  stages: ExecutionStage[];
  approvalDraft: ApprovalDraft | null;
  blockedReason: string | null;
  completionReply: string;
  resultSummary: string;
  requiredMcp?: 'chrome' | 'gmail' | 'github';
  outputArtifact?: OutputArtifact | null;
}

export interface CommandPreset {
  id: string;
  keyHint: string;
  label: string;
  shortDesc: string;
  transcript: string;
  zone: SafetyZone;
  icon: 'globe' | 'mail' | 'git' | 'sparkles';
}

export interface McpConnector {
  id: 'chrome' | 'gmail' | 'github' | 'payments';
  name: string;
  subtitle: string;
  enabled: boolean;
  locked: boolean;
  zone: SafetyZone;
  lockReason?: string;
}

export interface ActivityEntry {
  id: string;
  timestamp: string;
  command: string;
  outcome: 'completed' | 'approved' | 'cancelled' | 'blocked';
  message: string;
}
