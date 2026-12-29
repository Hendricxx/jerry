import type {
  AssistantState,
  CommandPlan,
  CommandPreset,
  ExecutionStage,
  McpConnector,
  PlannerStep,
  SafetyZone,
} from '../types/jarvis';

export const DEFAULT_TRANSCRIPT =
  'Hey Jarvis, open Chrome, search YouTube, and draft an email to Sara...';

export const COMMAND_PRESETS: CommandPreset[] = [
  {
    id: 'youtube',
    keyHint: '1',
    label: 'Open YouTube & Tutorial',
    shortDesc: 'Green Zone · Auto-run',
    transcript:
      'Hey Jarvis, open Chrome, search YouTube for a React Three Fiber tutorial, and play the top result.',
    zone: 'GREEN',
    icon: 'globe',
  },
  {
    id: 'email',
    keyHint: '2',
    label: 'Draft Email to Sara',
    shortDesc: 'Yellow Zone · Approval Gate',
    transcript:
      'Hey Jarvis, draft an email to Sara with the Q4 launch timeline and pause for my approval before sending.',
    zone: 'YELLOW',
    icon: 'mail',
  },
  {
    id: 'repo',
    keyHint: '3',
    label: 'Clone & Summarize Repo',
    shortDesc: 'Green Zone · Read-only',
    transcript:
      'Hey Jarvis, inspect the acme/hud-core GitHub repository and summarize its architecture and recent commits.',
    zone: 'GREEN',
    icon: 'git',
  },
  {
    id: 'prompt',
    keyHint: '4',
    label: 'Generate AI Prompt',
    shortDesc: 'Green Zone · Local synth',
    transcript:
      'Hey Jarvis, generate a structured system prompt for reviewing UI accessibility and responsive breakpoints.',
    zone: 'GREEN',
    icon: 'sparkles',
  },
];

export const INITIAL_MCP_CONNECTORS: McpConnector[] = [
  {
    id: 'chrome',
    name: 'Chrome / Playwright',
    subtitle: 'Browser navigation & DOM',
    enabled: true,
    locked: false,
    zone: 'GREEN',
  },
  {
    id: 'gmail',
    name: 'Gmail Draft-Only',
    subtitle: 'Pauses at Approval Gate',
    enabled: true,
    locked: false,
    zone: 'YELLOW',
  },
  {
    id: 'github',
    name: 'GitHub Reader',
    subtitle: 'Read-only repo analysis',
    enabled: true,
    locked: false,
    zone: 'GREEN',
  },
  {
    id: 'payments',
    name: 'Delete / Payments',
    subtitle: 'LOCKED — Red Zone',
    enabled: false,
    locked: true,
    zone: 'RED',
    lockReason:
      'Blocked by safety policy: irreversible deletions, file wipes, and financial transfers can never auto-run or be enabled in this prototype.',
  },
];

export interface StateMeta {
  label: string;
  headline: string;
  subline: string;
  color: string;
  dotClass: string;
}

export function getStateMeta(state: AssistantState): StateMeta {
  switch (state) {
    case 'LISTENING':
      return {
        label: 'LISTENING · STT',
        headline: 'Listening…',
        subline: 'Speak now or type below',
        color: '#FB923C',
        dotClass: 'bg-[#FB923C]',
      };
    case 'PLANNING':
      return {
        label: 'PLANNING · LLM',
        headline: 'Planning',
        subline: 'Structuring safe steps',
        color: '#FBBF24',
        dotClass: 'bg-[#FBBF24]',
      };
    case 'EXECUTING':
      return {
        label: 'EXECUTING · MCP',
        headline: 'Executing',
        subline: 'Running approved actions',
        color: '#FDE68A',
        dotClass: 'bg-[#FDE68A]',
      };
    case 'APPROVAL_REQUIRED':
      return {
        label: 'AWAITING APPROVAL',
        headline: 'Approval required',
        subline: 'Review the draft before sending',
        color: '#F59E0B',
        dotClass: 'bg-[#F59E0B]',
      };
    case 'IDLE':
    default:
      return {
        label: 'IDLE · READY',
        headline: 'How can I help?',
        subline: 'Click orb or press Space',
        color: '#FBBF24',
        dotClass: 'bg-[#FBBF24]',
      };
  }
}

export function createIdleStages(): ExecutionStage[] {
  return [
    {
      id: 'stt',
      index: 1,
      label: '1. Ears / STT',
      subsystem: 'Web Speech · Fallback',
      summary: 'Waiting for voice input or typed command',
      durationMs: 0,
      zone: 'GREEN',
      status: 'pending',
    },
    {
      id: 'llm',
      index: 2,
      label: '2. Brain / LLM Plan',
      subsystem: 'Structured Planner',
      summary: 'Maps natural intent to zoned JSON actions',
      durationMs: 0,
      zone: 'GREEN',
      status: 'pending',
    },
    {
      id: 'dom',
      index: 3,
      label: '3. Screen Eyes / DOM',
      subsystem: 'Context Inspector',
      summary: 'Reads active window targets before acting',
      durationMs: 0,
      zone: 'GREEN',
      status: 'pending',
    },
    {
      id: 'mcp',
      index: 4,
      label: '4. PC Hands / MCP',
      subsystem: 'Tool Execution',
      summary: 'Runs Green Zone tools, pauses on Yellow Zone',
      durationMs: 0,
      zone: 'GREEN',
      status: 'pending',
    },
    {
      id: 'tts',
      index: 5,
      label: '5. Voice Reply / TTS',
      subsystem: 'Audio Confirmation',
      summary: 'Speaks concise completion or gate prompt',
      durationMs: 0,
      zone: 'GREEN',
      status: 'pending',
    },
  ];
}

const RED_ZONE_PATTERNS =
  /\b(delete|wipe|erase|format|rm\s+-rf|drop\s+table|pay|payment|wire|transfer\s+\$?|purchase|buy\s+now|checkout|charge\s+card|send\s+money)\b/i;

const EMAIL_PATTERNS =
  /\b(email|mail|gmail|send\s+(a\s+)?message|draft\s+.*to|reply\s+to)\b/i;

const YOUTUBE_PATTERNS = /\b(youtube|video|tutorial|chrome|browser|watch|open\s+tab)\b/i;

const REPO_PATTERNS = /\b(github|repo|repository|clone|commit|pull\s+request|readme)\b/i;

const PROMPT_PATTERNS = /\b(prompt|system\s+prompt|template|rubric|generate\s+ai)\b/i;

function extractRecipientName(input: string): string {
  const match = input.match(/\bto\s+([A-Z][a-z]+|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i);
  if (!match) return 'Sara';
  return match[1];
}

function recipientToEmail(name: string): string {
  if (name.includes('@')) return name;
  return `${name.toLowerCase().replace(/[^a-z0-9]/g, '')}@studio-team.example`;
}

export function classifyCommandIntent(
  rawInput: string
): 'red_blocked' | 'email' | 'youtube' | 'repo' | 'prompt' | 'custom' {
  const text = rawInput.trim();
  if (RED_ZONE_PATTERNS.test(text)) return 'red_blocked';
  if (EMAIL_PATTERNS.test(text)) return 'email';
  if (YOUTUBE_PATTERNS.test(text)) return 'youtube';
  if (REPO_PATTERNS.test(text)) return 'repo';
  if (PROMPT_PATTERNS.test(text)) return 'prompt';
  return 'custom';
}

export function buildPlanForCommand(rawInput: string): CommandPlan {
  const cleaned = rawInput.trim() || COMMAND_PRESETS[0].transcript;
  const intent = classifyCommandIntent(cleaned);
  const id = `plan-${Date.now().toString(36)}`;

  if (intent === 'red_blocked') {
    const plannerSteps: PlannerStep[] = [
      {
        step: 1,
        action: 'classify_safety_zone',
        target: 'policy://red-zone-guard',
        zone: 'RED',
        needs_user_approval: true,
        mcp: 'safety_guard',
        detail: 'Matched restricted destructive or payment intent.',
      },
      {
        step: 2,
        action: 'halt_execution',
        target: cleaned.slice(0, 60),
        zone: 'RED',
        needs_user_approval: false,
        mcp: 'safety_guard',
        detail: 'Execution aborted before calling any MCP tool.',
      },
    ];
    return {
      id,
      title: 'Blocked Destructive / Payment Action',
      transcript: cleaned,
      plannerSteps,
      stages: [
        {
          id: 'stt',
          index: 1,
          label: '1. Ears / STT',
          subsystem: 'Web Speech · Fallback',
          summary: 'Captured command text cleanly',
          durationMs: 184,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'llm',
          index: 2,
          label: '2. Brain / LLM Plan',
          subsystem: 'Safety Classifier',
          summary: 'Flagged command as Red Zone (irreversible / financial)',
          durationMs: 242,
          zone: 'RED',
          status: 'pending',
        },
        {
          id: 'dom',
          index: 3,
          label: '3. Screen Eyes / DOM',
          subsystem: 'Skipped',
          summary: 'No screen target accessed due to policy block',
          durationMs: 0,
          zone: 'RED',
          status: 'pending',
        },
        {
          id: 'mcp',
          index: 4,
          label: '4. PC Hands / MCP',
          subsystem: 'Red Zone Lock',
          summary: 'Delete / Payments connector is permanently locked',
          durationMs: 12,
          zone: 'RED',
          status: 'pending',
        },
        {
          id: 'tts',
          index: 5,
          label: '5. Voice Reply / TTS',
          subsystem: 'Policy Notice',
          summary: 'Announced Red Zone refusal',
          durationMs: 110,
          zone: 'RED',
          status: 'pending',
        },
      ],
      approvalDraft: null,
      blockedReason:
        'This request matched a Red Zone rule (delete, wipe, or payment). JARVIS will never execute irreversible or financial actions automatically.',
      completionReply:
        'Blocked. I cannot run delete or payment commands in Red Zone mode.',
      resultSummary: 'Policy block enforced — zero external actions taken.',
    };
  }

  if (intent === 'email') {
    const recipientName = extractRecipientName(cleaned);
    const displayRecipient = recipientName.includes('@')
      ? recipientName
      : recipientName.charAt(0).toUpperCase() + recipientName.slice(1);
    const toAddress = recipientToEmail(recipientName);
    const isSaraPreset = recipientName.toLowerCase() === 'sara';

    const plannerSteps: PlannerStep[] = [
      {
        step: 1,
        action: 'resolve_contact',
        target: `contacts://${recipientName.toLowerCase()}`,
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'gmail_draft_only',
        detail: `Resolved ${displayRecipient} → ${toAddress}`,
      },
      {
        step: 2,
        action: 'inspect_screen_context',
        target: 'window://active-workspace',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'screen_eyes',
        detail: 'Collected Q4 milestones and open thread notes',
      },
      {
        step: 3,
        action: 'compose_email_draft',
        target: `mailto:${toAddress}`,
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'gmail_draft_only',
        detail: 'Prepared editable draft inside local preview buffer',
      },
      {
        step: 4,
        action: 'send_email',
        target: `mailto:${toAddress}`,
        zone: 'YELLOW',
        needs_user_approval: true,
        mcp: 'gmail_draft_only',
        detail: 'Halted at Preview & Approval Gate until user clicks Approve',
      },
    ];

    return {
      id,
      title: `Draft Email to ${displayRecipient}`,
      transcript: cleaned,
      plannerSteps,
      stages: [
        {
          id: 'stt',
          index: 1,
          label: '1. Ears / STT',
          subsystem: 'Web Speech · Fallback',
          summary: 'Transcribed email instruction with recipient entity',
          durationMs: 215,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'llm',
          index: 2,
          label: '2. Brain / LLM Plan',
          subsystem: 'Structured Planner',
          summary: 'Marked send_email as Yellow Zone requiring approval',
          durationMs: 368,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'dom',
          index: 3,
          label: '3. Screen Eyes / DOM',
          subsystem: 'Workspace Reader',
          summary: isSaraPreset
            ? 'Pulled Q4 timeline bullets from active notes window'
            : 'Gathered context from current active workspace',
          durationMs: 294,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'mcp',
          index: 4,
          label: '4. PC Hands / MCP',
          subsystem: 'Gmail Draft-Only',
          summary: 'Paused at Preview & Approval Gate — nothing sent yet',
          durationMs: 412,
          zone: 'YELLOW',
          status: 'pending',
        },
        {
          id: 'tts',
          index: 5,
          label: '5. Voice Reply / TTS',
          subsystem: 'Approval Prompt',
          summary: 'Waiting for Approve & Send or Cancel Draft',
          durationMs: 185,
          zone: 'YELLOW',
          status: 'pending',
        },
      ],
      approvalDraft: {
        id: `draft-${id}`,
        type: 'email',
        to: toAddress,
        subject: isSaraPreset
          ? 'Q4 Launch Timeline — Quick Alignment'
          : `Follow-up — ${displayRecipient}`,
        body: isSaraPreset
          ? `Hi Sara,\n\nSharing a quick snapshot of the Q4 launch timeline:\n• Nov 12 — Interactive HUD prototype sign-off\n• Nov 20 — Accessibility & responsive QA pass\n• Dec 02 — Staged release rollout\n\nLet me know if you want to adjust any milestone before Friday.\n\nBest,\nAlex`
          : `Hi ${displayRecipient},\n\nFollowing up on your request: "${cleaned}"\n\nI've prepared this draft inside JARVIS so you can review and edit every line before sending.\n\nBest,\nAlex`,
        warning: 'Nothing has been sent yet',
        approvedReply: 'Email sent. Anything else?',
        cancelledReply: 'Draft cancelled. No message was sent.',
      },
      blockedReason: null,
      completionReply: 'Email draft ready. Please review and approve before sending.',
      resultSummary: 'Paused at Yellow Zone gate awaiting user confirmation.',
      requiredMcp: 'gmail',
      outputArtifact: null,
    };
  }

  if (intent === 'youtube') {
    const plannerSteps: PlannerStep[] = [
      {
        step: 1,
        action: 'focus_or_launch',
        target: 'app://chrome',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'chrome_playwright',
        detail: 'Launched headless Chromium profile session',
      },
      {
        step: 2,
        action: 'navigate_url',
        target: 'https://youtube.com/results?search_query=react+three+fiber+tutorial',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'chrome_playwright',
        detail: 'Opened search results in active tab',
      },
      {
        step: 3,
        action: 'read_dom_results',
        target: 'ytd-video-renderer:first-child',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'screen_eyes',
        detail: 'Selected top tutorial (18m 42s · High rating)',
      },
      {
        step: 4,
        action: 'click_play',
        target: 'button.ytp-play-button',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'chrome_playwright',
        detail: 'Started video playback in theater layout',
      },
    ];

    return {
      id,
      title: 'Open YouTube & Tutorial',
      transcript: cleaned,
      plannerSteps,
      stages: [
        {
          id: 'stt',
          index: 1,
          label: '1. Ears / STT',
          subsystem: 'Web Speech · Fallback',
          summary: 'Captured Chrome & YouTube search intent',
          durationMs: 192,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'llm',
          index: 2,
          label: '2. Brain / LLM Plan',
          subsystem: 'Structured Planner',
          summary: 'Generated 4 Green Zone browser steps',
          durationMs: 310,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'dom',
          index: 3,
          label: '3. Screen Eyes / DOM',
          subsystem: 'DOM Accessibility Tree',
          summary: 'Located top tutorial card & playback button',
          durationMs: 268,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'mcp',
          index: 4,
          label: '4. PC Hands / MCP',
          subsystem: 'Chrome / Playwright',
          summary: 'Navigated to YouTube and triggered playback',
          durationMs: 425,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'tts',
          index: 5,
          label: '5. Voice Reply / TTS',
          subsystem: 'Audio Confirmation',
          summary: 'Spoke: "Playing the top tutorial now."',
          durationMs: 148,
          zone: 'GREEN',
          status: 'pending',
        },
      ],
      approvalDraft: null,
      blockedReason: null,
      completionReply: 'YouTube tutorial is open and playing in Chrome.',
      resultSummary: '4 / 4 Green Zone browser actions completed cleanly.',
      requiredMcp: 'chrome',
      outputArtifact: {
        title: 'Browser Action Result',
        kind: 'action',
        content: [
          'Action: Launch Chrome & open YouTube search',
          'Query: react three fiber tutorial',
          'Selected Result: Top rated tutorial (18m 42s)',
          'Mode: Theater layout · Playback started (simulated)',
          'Safety Zone: Green Zone (auto-run)',
        ].join('\n'),
      },
    };
  }

  if (intent === 'repo') {
    const plannerSteps: PlannerStep[] = [
      {
        step: 1,
        action: 'fetch_repo_metadata',
        target: 'github://acme/hud-core',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'github_reader',
        detail: 'Read branch main, TypeScript 5.x, Vite build',
      },
      {
        step: 2,
        action: 'scan_directory_tree',
        target: 'github://acme/hud-core/src',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'github_reader',
        detail: 'Indexed 24 source modules and 6 test specs',
      },
      {
        step: 3,
        action: 'read_recent_commits',
        target: 'github://acme/hud-core/commits?limit=5',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'github_reader',
        detail: 'Summarized 5 commits covering orb canvas & gate UI',
      },
      {
        step: 4,
        action: 'render_architecture_brief',
        target: 'hud://summary-buffer',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'local_synth',
        detail: 'Delivered concise summary without modifying repo files',
      },
    ];

    return {
      id,
      title: 'Clone & Summarize Repo',
      transcript: cleaned,
      plannerSteps,
      stages: [
        {
          id: 'stt',
          index: 1,
          label: '1. Ears / STT',
          subsystem: 'Web Speech · Fallback',
          summary: 'Captured read-only repository request',
          durationMs: 176,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'llm',
          index: 2,
          label: '2. Brain / LLM Plan',
          subsystem: 'Structured Planner',
          summary: 'Scoped to read-only GitHub Reader connector',
          durationMs: 325,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'dom',
          index: 3,
          label: '3. Screen Eyes / DOM',
          subsystem: 'Code Tree Parser',
          summary: 'Detected 3 UI layers + decoupled planner tests',
          durationMs: 288,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'mcp',
          index: 4,
          label: '4. PC Hands / MCP',
          subsystem: 'GitHub Reader',
          summary: 'Read metadata & recent 5 commits (no writes)',
          durationMs: 410,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'tts',
          index: 5,
          label: '5. Voice Reply / TTS',
          subsystem: 'Audio Confirmation',
          summary: 'Spoke concise repo summary',
          durationMs: 162,
          zone: 'GREEN',
          status: 'pending',
        },
      ],
      approvalDraft: null,
      blockedReason: null,
      completionReply:
        'Summary ready: acme/hud-core has 24 modules, clean tests, and zero write actions.',
      resultSummary: 'Read-only scan complete: React + Canvas HUD + approval gate.',
      requiredMcp: 'github',
      outputArtifact: {
        title: 'acme/hud-core — Repo Summary',
        kind: 'summary',
        content: [
          'Repository: acme/hud-core (branch: main, read-only)',
          'Stack: React 19 · TypeScript · Vite · Tailwind CSS · Framer Motion',
          'Structure: 24 source modules · 6 unit test specs',
          '',
          'Key Architecture:',
          '• VoiceOrb — procedural 60fps Canvas 2D holographic sphere',
          '• planner.ts — deterministic intent router & safety zone rules',
          '• ApprovalGateCard — mandatory Yellow Zone pause before sending email',
          '• DetailsDrawer — collapsible pipeline log, JSON view, and MCP controls',
          '',
          'Recent Commits (last 5):',
          '1. feat: add golden neural sphere orb & fullscreen focus mode',
          '2. feat: enforce Red Zone lock on Delete / Payments MCP',
          '3. fix: prevent Escape race condition across stacked dialogs',
          '4. test: add planner JSON schema and approval gate unit tests',
          '5. style: refine responsive HUD spacing for 320px–3840px',
        ].join('\n'),
      },
    };
  }

  if (intent === 'prompt') {
    const plannerSteps: PlannerStep[] = [
      {
        step: 1,
        action: 'extract_constraints',
        target: 'prompt://accessibility-review',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'local_synth',
        detail: 'Identified WCAG AA contrast, focus rings, touch sizes',
      },
      {
        step: 2,
        action: 'add_viewport_matrix',
        target: 'matrix://320-to-3840',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'local_synth',
        detail: 'Added 320px, 390px, 768px, 1440px, and 3840px checks',
      },
      {
        step: 3,
        action: 'format_system_prompt',
        target: 'buffer://clipboard-ready',
        zone: 'GREEN',
        needs_user_approval: false,
        mcp: 'local_synth',
        detail: 'Structured role, rubric, and JSON output schema',
      },
    ];

    return {
      id,
      title: 'Generate AI Prompt',
      transcript: cleaned,
      plannerSteps,
      stages: [
        {
          id: 'stt',
          index: 1,
          label: '1. Ears / STT',
          subsystem: 'Web Speech · Fallback',
          summary: 'Captured prompt generation criteria',
          durationMs: 165,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'llm',
          index: 2,
          label: '2. Brain / LLM Plan',
          subsystem: 'Structured Planner',
          summary: 'Assembled rubric-based prompt blueprint',
          durationMs: 284,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'dom',
          index: 3,
          label: '3. Screen Eyes / DOM',
          subsystem: 'Viewport Analyzer',
          summary: 'Mapped responsive breakpoints for review checklist',
          durationMs: 210,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'mcp',
          index: 4,
          label: '4. PC Hands / MCP',
          subsystem: 'Local Prompt Synth',
          summary: 'Generated ready-to-paste structured system prompt',
          durationMs: 340,
          zone: 'GREEN',
          status: 'pending',
        },
        {
          id: 'tts',
          index: 5,
          label: '5. Voice Reply / TTS',
          subsystem: 'Audio Confirmation',
          summary: 'Spoke: "Your structured prompt is ready."',
          durationMs: 132,
          zone: 'GREEN',
          status: 'pending',
        },
      ],
      approvalDraft: null,
      blockedReason: null,
      completionReply: 'Structured AI review prompt generated and ready to inspect.',
      resultSummary: '3-stage prompt scaffold built locally (0 API keys used).',
      outputArtifact: {
        title: 'Generated Accessibility Review Prompt',
        kind: 'prompt',
        content: [
          'Role: Senior Accessibility & Responsive UI Auditor',
          'Task: Review the provided interface against WCAG AA and responsive layout standards.',
          '',
          'Check Criteria:',
          '1. Contrast & legibility — verify >= 4.5:1 body text and >= 3:1 large text.',
          '2. Keyboard & focus — confirm Tab order, visible focus rings, and Escape dismissal.',
          '3. ARIA semantics — audit roles, aria-labels, aria-pressed, and live regions.',
          '4. Viewport matrix — test 320×568, 390×844, 768×1024, 1440×900, and 3840×2160.',
          '5. Motion safety — ensure prefers-reduced-motion freezes continuous animations.',
          '',
          'Output Format: JSON array with { severity, viewport, issue, recommended_fix }.',
        ].join('\n'),
      },
    };
  }

  // Dynamic custom command
  const topic = cleaned.length > 48 ? `${cleaned.slice(0, 48)}…` : cleaned;
  const plannerSteps: PlannerStep[] = [
    {
      step: 1,
      action: 'parse_custom_intent',
      target: 'nlp://command-buffer',
      zone: 'GREEN',
      needs_user_approval: false,
      mcp: 'local_synth',
      detail: `Parsed custom directive: "${topic}"`,
    },
    {
      step: 2,
      action: 'inspect_active_surface',
      target: 'window://foreground',
      zone: 'GREEN',
      needs_user_approval: false,
      mcp: 'screen_eyes',
      detail: 'Checked visible controls and safe execution scope',
    },
    {
      step: 3,
      action: 'execute_sandboxed_action',
      target: 'sandbox://dry-run',
      zone: 'GREEN',
      needs_user_approval: false,
      mcp: 'chrome_playwright',
      detail: 'Executed reversible dry-run in local mock environment',
    },
  ];

  return {
    id,
    title: 'Custom Command Plan',
    transcript: cleaned,
    plannerSteps,
    stages: [
      {
        id: 'stt',
        index: 1,
        label: '1. Ears / STT',
        subsystem: 'Custom Input Buffer',
        summary: `Received: "${topic}"`,
        durationMs: 145,
        zone: 'GREEN',
        status: 'pending',
      },
      {
        id: 'llm',
        index: 2,
        label: '2. Brain / LLM Plan',
        subsystem: 'Dynamic Planner',
        summary: 'Generated tailored 3-step Green Zone plan',
        durationMs: 296,
        zone: 'GREEN',
        status: 'pending',
      },
      {
        id: 'dom',
        index: 3,
        label: '3. Screen Eyes / DOM',
        subsystem: 'Context Inspector',
        summary: 'Verified target safety before running',
        durationMs: 238,
        zone: 'GREEN',
        status: 'pending',
      },
      {
        id: 'mcp',
        index: 4,
        label: '4. PC Hands / MCP',
        subsystem: 'Local Sandbox',
        summary: 'Completed reversible simulation step',
        durationMs: 365,
        zone: 'GREEN',
        status: 'pending',
      },
      {
        id: 'tts',
        index: 5,
        label: '5. Voice Reply / TTS',
        subsystem: 'Audio Confirmation',
        summary: 'Spoke concise custom execution confirmation',
        durationMs: 140,
        zone: 'GREEN',
        status: 'pending',
      },
    ],
    approvalDraft: null,
    blockedReason: null,
    completionReply: 'Custom command simulation complete.',
    resultSummary: `Dynamic plan completed for "${topic}".`,
    outputArtifact: {
      title: 'Custom Command Dry-Run',
      kind: 'action',
      content: [
        `Directive: ${cleaned}`,
        'Safety Zone: Green Zone (reversible local simulation)',
        'Steps Executed: 3 / 3',
        'External Side Effects: None (mock mode)',
      ].join('\n'),
    },
  };
}

export function getDisabledMcpConnector(
  plan: CommandPlan,
  connectors: McpConnector[]
): McpConnector | null {
  if (!plan.requiredMcp) return null;
  const conn = connectors.find((c) => c.id === plan.requiredMcp);
  if (!conn || conn.enabled) return null;
  return conn;
}

export function sanitizeStoredConnectors(raw: unknown): McpConnector[] {
  if (!Array.isArray(raw)) return INITIAL_MCP_CONNECTORS;
  const map = new Map<string, boolean>();
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      'id' in item &&
      'enabled' in item &&
      typeof (item as { id: unknown }).id === 'string' &&
      typeof (item as { enabled: unknown }).enabled === 'boolean'
    ) {
      map.set((item as { id: string }).id, (item as { enabled: boolean }).enabled);
    }
  }
  return INITIAL_MCP_CONNECTORS.map((base) => {
    if (base.locked) {
      return { ...base, enabled: false, locked: true };
    }
    const stored = map.get(base.id);
    return typeof stored === 'boolean' ? { ...base, enabled: stored } : base;
  });
}

export function countCompletedSteps(stages: ExecutionStage[]): number {
  return stages.filter((s) => s.status === 'completed').length;
}

export function getZoneBadgeColor(zone: SafetyZone): string {
  switch (zone) {
    case 'YELLOW':
      return '#F59E0B';
    case 'RED':
      return '#EF4444';
    case 'GREEN':
    default:
      return '#2DD4BF';
  }
}

export function formatTimeStamp(date: Date = new Date()): string {
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
