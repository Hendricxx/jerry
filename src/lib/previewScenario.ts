import type { BrainPlan, JarvisServerMessage } from './jarvisProtocol';

/**
 * Emits authentic server-protocol packets for opt-in Offline Preview Mode only.
 * Activated strictly by explicit user click when backend/server.py is offline.
 */
export function buildPreviewInitPackets(): JarvisServerMessage[] {
  const ts = new Date().toISOString();
  return [
    {
      type: 'mcp_status',
      connected: [
        { name: 'fetch', risk: 'low', tools: 1 },
        { name: 'filesystem', risk: 'medium', tools: 4 },
      ],
      builtin_count: 6,
      ts,
    },
    {
      type: 'state',
      state: 'idle',
      detail: 'Interactive preview active (no backend required)',
      ts,
    },
  ];
}

export function classifyPreviewTurn(
  text: string,
  includeScreen: boolean
): {
  plan: BrainPlan;
  requiresApproval: boolean;
  approvalRequestId?: string;
  approvalRisk?: 'medium' | 'high';
  errorMessage?: string;
  toolOutput: string;
} {
  const lower = text.toLowerCase();

  if (/\b(error|fail|crash|broken)\b/.test(lower)) {
    return {
      plan: {
        intent: 'question',
        spoken_reply: 'Simulating a backend error event for UI verification.',
        risk_level: 'low',
        needs_approval: false,
        steps: [
          {
            tool: 'diagnostics_probe',
            target: 'backend://runtime',
            description: 'Trigger simulated runtime error notification',
          },
        ],
      },
      requiresApproval: false,
      errorMessage: 'Simulated backend error: Gemini API rate limit reached (HTTP 429). Retry in a moment.',
      toolOutput: 'Simulated runtime fault emitted.',
    };
  }

  if (/\b(email|mail|send|delete|wipe|rm|write|install|post|shell|run)\b/.test(lower)) {
    const isHigh = /\b(delete|wipe|rm|drop|pay|transfer)\b/.test(lower);
    const requestId = `prev-${Date.now().toString(36).slice(-6)}`;
    return {
      plan: {
        intent: 'action',
        spoken_reply: 'This action requires your approval before I run it.',
        risk_level: isHigh ? 'high' : 'medium',
        needs_approval: true,
        steps: [
          {
            tool: isHigh ? 'delete_file' : 'send_email',
            target: isHigh ? '/workspace/temp-cache.log' : 'sara@studio-team.example',
            description: isHigh
              ? `Confirm permanent action requested: "${text}"`
              : `Send drafted message for: "${text}"`,
            args: isHigh
              ? { path: '/workspace/temp-cache.log', recursive: false, backup: true }
              : {
                  to: 'sara@studio-team.example',
                  subject: 'Q4 Launch Timeline Update',
                  include_screen: includeScreen,
                },
          },
        ],
      },
      requiresApproval: true,
      approvalRequestId: requestId,
      approvalRisk: isHigh ? 'high' : 'medium',
      toolOutput: isHigh
        ? 'Action executed in preview sandbox (no real file touched).'
        : 'Preview email dispatched to sara@studio-team.example.',
    };
  }

  if (includeScreen || /\b(screen|look|see|visible|window)\b/.test(lower)) {
    return {
      plan: {
        intent: 'screen_help',
        spoken_reply: 'I inspected your current screen context and summarized what is visible.',
        risk_level: 'low',
        needs_approval: false,
        steps: [
          {
            tool: 'screen_eyes',
            target: 'display://primary',
            description: 'Analyze attached live monitor snapshot',
            args: { include_screen: includeScreen },
          },
        ],
      },
      requiresApproval: false,
      toolOutput: 'Screen capture attached (preview): JARVIS HUD active with golden orb stage.',
    };
  }

  return {
    plan: {
      intent: /\?|\b(what|time|weather|how|who|when)\b/.test(lower) ? 'question' : 'chat',
      spoken_reply: `Processed "${text}" cleanly in interactive preview mode.`,
      risk_level: 'low',
      needs_approval: false,
      steps: [
        {
          tool: 'get_system_time',
          target: 'local://clock',
          description: 'Fetch current local date and time (safe built-in)',
        },
      ],
    },
    requiresApproval: false,
    toolOutput: `Preview result for "${text}" — Local time: ${new Date().toLocaleTimeString('en-US')}`,
  };
}
