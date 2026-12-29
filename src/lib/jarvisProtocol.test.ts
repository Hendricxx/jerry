import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPROVAL_TIMEOUT_MS,
  DEFAULT_WS_URL,
  VALID_JARVIS_STATES,
  buildClientPayload,
  deriveHealthUrl,
  getApprovalSecondsLeft,
  getConnectionStatusAfterClose,
  getJarvisStateMeta,
  getReconnectDelayMs,
  isBusyState,
  parseServerMessage,
  shouldAutoScroll,
} from './jarvisProtocol.ts';
import { buildPreviewInitPackets, classifyPreviewTurn } from './previewScenario.ts';

test('deriveHealthUrl converts ws/wss endpoints to http/https /health', () => {
  assert.equal(deriveHealthUrl(DEFAULT_WS_URL), 'http://127.0.0.1:8000/health');
  assert.equal(deriveHealthUrl('wss://jarvis.local:9000/ws'), 'https://jarvis.local:9000/health');
  assert.equal(deriveHealthUrl('ws://localhost:8000/ws/?token=abc'), 'http://localhost:8000/health');
  assert.equal(deriveHealthUrl(''), 'http://127.0.0.1:8000/health');
});

test('exponential reconnect backoff follows 1s -> 2s -> 4s -> 8s -> max 10s', () => {
  assert.equal(getReconnectDelayMs(0), 1000);
  assert.equal(getReconnectDelayMs(1), 2000);
  assert.equal(getReconnectDelayMs(2), 4000);
  assert.equal(getReconnectDelayMs(3), 8000);
  assert.equal(getReconnectDelayMs(4), 10000);
  assert.equal(getReconnectDelayMs(12), 10000);
});

test('connection status shifts from reconnecting to offline after 3 retries', () => {
  assert.equal(getConnectionStatusAfterClose(0), 'reconnecting');
  assert.equal(getConnectionStatusAfterClose(2), 'reconnecting');
  assert.equal(getConnectionStatusAfterClose(3), 'offline');
  assert.equal(getConnectionStatusAfterClose(7), 'offline');
});

test('all 7 exact orb states have valid metadata and ARIA labels', () => {
  const expected = [
    'idle',
    'listening',
    'thinking',
    'awaiting_approval',
    'executing',
    'speaking',
    'error',
  ] as const;
  assert.equal(VALID_JARVIS_STATES.size, 7);
  assert.equal(getJarvisStateMeta('idle').ariaLabel, 'JARVIS Idle');
  for (const state of expected) {
    assert.ok(VALID_JARVIS_STATES.has(state));
    const meta = getJarvisStateMeta(state);
    assert.ok(meta.label.length > 0);
    assert.ok(meta.headline.length > 0);
    assert.ok(meta.ariaLabel.startsWith('JARVIS '));
    assert.match(meta.color, /^#[0-9A-F]{6}$/i);
  }
  assert.equal(isBusyState('idle'), false);
  assert.equal(isBusyState('error'), false);
  assert.equal(isBusyState('awaiting_approval'), true);
  assert.equal(isBusyState('thinking'), true);
  assert.equal(isBusyState('speaking'), true);
});

test('parseServerMessage accepts every valid backend contract message', () => {
  const ts = '2026-12-28T20:00:00.000Z';

  const stateMsg = parseServerMessage(
    JSON.stringify({ type: 'state', state: 'awaiting_approval', detail: 'Paused', ts })
  );
  assert.deepEqual(stateMsg, {
    type: 'state',
    state: 'awaiting_approval',
    detail: 'Paused',
    ts,
  });

  const transcriptMsg = parseServerMessage(
    JSON.stringify({ type: 'transcript', role: 'assistant', text: 'Hello', ts })
  );
  assert.deepEqual(transcriptMsg, {
    type: 'transcript',
    role: 'assistant',
    text: 'Hello',
    ts,
  });

  const planMsg = parseServerMessage(
    JSON.stringify({
      type: 'plan',
      plan: {
        intent: 'screen_help',
        spoken_reply: 'Looking now.',
        risk_level: 'low',
        needs_approval: false,
        steps: [{ tool: 'screen_eyes', target: 'display://1', description: 'Capture' }],
      },
      ts,
    })
  );
  assert.equal(planMsg?.type, 'plan');
  assert.equal(planMsg?.type === 'plan' && planMsg.plan?.intent, 'screen_help');

  const approvalMsg = parseServerMessage(
    JSON.stringify({
      type: 'approval_request',
      request_id: 'a1b2c3d4',
      risk_level: 'high',
      step: {
        tool: 'delete_file',
        target: '/tmp/foo',
        description: 'Remove file',
        args: { force: true },
      },
      ts,
    })
  );
  assert.equal(approvalMsg?.type, 'approval_request');
  assert.equal(approvalMsg?.type === 'approval_request' && approvalMsg.risk_level, 'high');

  const toolResultMsg = parseServerMessage(
    JSON.stringify({
      type: 'tool_result',
      tool: 'fetch',
      status: 'ok',
      output: '<script>alert(1)</script>',
      ts,
    })
  );
  assert.equal(toolResultMsg?.type, 'tool_result');
  assert.equal(
    toolResultMsg?.type === 'tool_result' && toolResultMsg.output,
    '<script>alert(1)</script>'
  );

  const mcpMsg = parseServerMessage(
    JSON.stringify({
      type: 'mcp_status',
      connected: [{ name: 'fetch', risk: 'low', tools: 1 }],
      builtin_count: 6,
      ts,
    })
  );
  assert.deepEqual(mcpMsg, {
    type: 'mcp_status',
    connected: [{ name: 'fetch', risk: 'low', tools: 1 }],
    builtin_count: 6,
    ts,
  });

  const errorMsg = parseServerMessage(
    JSON.stringify({ type: 'error', message: 'Boom', ts })
  );
  assert.deepEqual(errorMsg, { type: 'error', message: 'Boom', ts });
});

test('parseServerMessage safely rejects malformed or invalid payloads', () => {
  assert.equal(parseServerMessage(''), null);
  assert.equal(parseServerMessage('{not-json'), null);
  assert.equal(parseServerMessage('null'), null);
  assert.equal(parseServerMessage('[]'), null);
  assert.equal(parseServerMessage(JSON.stringify({ type: 'unknown_event' })), null);
  assert.equal(parseServerMessage(JSON.stringify({ type: 'state', state: 'BOGUS' })), null);
  assert.equal(parseServerMessage(JSON.stringify({ type: 'transcript', role: 'system', text: 'x' })), null);
  assert.equal(parseServerMessage(JSON.stringify({ type: 'approval_request', request_id: '', step: {} })), null);
  assert.equal(parseServerMessage(JSON.stringify({ type: 'approval_request', request_id: 'abc' })), null);
});

test('buildClientPayload attaches ISO timestamp and preserves exact protocol keys', () => {
  const iso = '2026-12-28T20:05:00.000Z';
  assert.deepEqual(
    buildClientPayload({ type: 'user_command', text: 'Hi', include_screen: true }, iso),
    { type: 'user_command', text: 'Hi', include_screen: true, ts: iso }
  );
  assert.deepEqual(
    buildClientPayload({ type: 'approval_response', request_id: 'req1', approved: false }, iso),
    { type: 'approval_response', request_id: 'req1', approved: false, ts: iso }
  );
  assert.deepEqual(buildClientPayload({ type: 'toggle_mic', enabled: true }, iso), {
    type: 'toggle_mic',
    enabled: true,
    ts: iso,
  });
  assert.deepEqual(buildClientPayload({ type: 'cancel_turn' }, iso), {
    type: 'cancel_turn',
    ts: iso,
  });
});

test('approval countdown clamps to 0s fail-closed and smart scroll detects bottom', () => {
  assert.equal(getApprovalSecondsLeft(1000 + APPROVAL_TIMEOUT_MS, 1000), 60);
  assert.equal(getApprovalSecondsLeft(1500, 1000), 1);
  assert.equal(getApprovalSecondsLeft(1000, 5000), 0);
  assert.equal(getApprovalSecondsLeft(null, 5000), 0);

  assert.equal(shouldAutoScroll(350, 500, 120), true);
  assert.equal(shouldAutoScroll(100, 500, 120), false);
});

test('preview scenario emits spec-valid packets and triggers approval/error flows', () => {
  const initPackets = buildPreviewInitPackets();
  assert.equal(initPackets[0].type, 'mcp_status');
  assert.equal(initPackets[1].type, 'state');

  const emailTurn = classifyPreviewTurn('Send email to Sara', false);
  assert.equal(emailTurn.requiresApproval, true);
  assert.equal(emailTurn.approvalRisk, 'medium');

  const deleteTurn = classifyPreviewTurn('Delete temp file', false);
  assert.equal(deleteTurn.requiresApproval, true);
  assert.equal(deleteTurn.approvalRisk, 'high');

  const screenTurn = classifyPreviewTurn('Check this', true);
  assert.equal(screenTurn.plan.intent, 'screen_help');

  const errorTurn = classifyPreviewTurn('Trigger error', false);
  assert.ok(errorTurn.errorMessage);
});
