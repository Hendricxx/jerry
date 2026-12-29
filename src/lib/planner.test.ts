import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMMAND_PRESETS,
  INITIAL_MCP_CONNECTORS,
  buildPlanForCommand,
  classifyCommandIntent,
  countCompletedSteps,
  createIdleStages,
  getDisabledMcpConnector,
  getStateMeta,
  sanitizeStoredConnectors,
} from './planner';

test('all 4 quick command presets produce valid planner JSON steps', () => {
  assert.equal(COMMAND_PRESETS.length, 4);
  for (const preset of COMMAND_PRESETS) {
    const plan = buildPlanForCommand(preset.transcript);
    assert.ok(plan.plannerSteps.length >= 3, `${preset.id} should have >=3 steps`);
    assert.equal(plan.stages.length, 5, `${preset.id} should map to 5 pipeline stages`);
    for (const step of plan.plannerSteps) {
      assert.ok(typeof step.step === 'number');
      assert.ok(step.action.length > 0);
      assert.ok(step.target.length > 0);
      assert.ok(['GREEN', 'YELLOW', 'RED'].includes(step.zone));
      assert.equal(typeof step.needs_user_approval, 'boolean');
    }
  }
});

test('email command enforces mandatory Yellow Zone approval gate', () => {
  const emailPreset = COMMAND_PRESETS.find((p) => p.id === 'email');
  assert.ok(emailPreset);
  const plan = buildPlanForCommand(emailPreset.transcript);
  assert.ok(plan.approvalDraft !== null, 'email plan must include approvalDraft');
  assert.equal(plan.approvalDraft?.type, 'email');
  assert.equal(plan.approvalDraft?.warning, 'Nothing has been sent yet');
  const sendStep = plan.plannerSteps.find((s) => s.action === 'send_email');
  assert.ok(sendStep);
  assert.equal(sendStep.zone, 'YELLOW');
  assert.equal(sendStep.needs_user_approval, true);
});

test('custom email command extracts recipient name and stays gated', () => {
  const plan = buildPlanForCommand('Draft a quick email to Marcus about sprint velocity');
  assert.ok(plan.approvalDraft !== null);
  assert.match(plan.approvalDraft!.to, /marcus/i);
  assert.equal(plan.plannerSteps.some((s) => s.needs_user_approval), true);
});

test('destructive or payment commands are blocked in Red Zone', () => {
  assert.equal(classifyCommandIntent('delete all my local files'), 'red_blocked');
  assert.equal(classifyCommandIntent('wire $500 payment now'), 'red_blocked');
  const blockedPlan = buildPlanForCommand('Delete production database and pay invoice');
  assert.ok(blockedPlan.blockedReason !== null);
  assert.equal(blockedPlan.approvalDraft, null);
  assert.equal(blockedPlan.plannerSteps[0].zone, 'RED');
});

test('custom non-sensitive command generates tailored Green Zone plan', () => {
  const plan = buildPlanForCommand('Organize my desktop screenshots by week');
  assert.equal(plan.title, 'Custom Command Plan');
  assert.equal(plan.blockedReason, null);
  assert.equal(plan.approvalDraft, null);
  assert.ok(plan.plannerSteps.every((s) => s.zone === 'GREEN'));
  assert.match(plan.plannerSteps[0].detail, /Organize my desktop screenshots/);
});

test('Delete / Payments MCP connector is permanently locked Red Zone', () => {
  const dangerMcp = INITIAL_MCP_CONNECTORS.find((m) => m.id === 'payments');
  assert.ok(dangerMcp);
  assert.equal(dangerMcp.locked, true);
  assert.equal(dangerMcp.enabled, false);
  assert.equal(dangerMcp.zone, 'RED');
  assert.ok((dangerMcp.lockReason ?? '').length > 10);
});

test('getDisabledMcpConnector blocks plans whose required MCP is turned off', () => {
  const ytPlan = buildPlanForCommand(COMMAND_PRESETS[0].transcript);
  assert.equal(getDisabledMcpConnector(ytPlan, INITIAL_MCP_CONNECTORS), null);
  const chromeOff = INITIAL_MCP_CONNECTORS.map((c) =>
    c.id === 'chrome' ? { ...c, enabled: false } : c
  );
  const disabled = getDisabledMcpConnector(ytPlan, chromeOff);
  assert.ok(disabled);
  assert.equal(disabled?.id, 'chrome');
});

test('sanitizeStoredConnectors never unlocks Red Zone payments connector', () => {
  const tampered = [
    { id: 'chrome', enabled: false },
    { id: 'payments', enabled: true },
  ];
  const sanitized = sanitizeStoredConnectors(tampered);
  assert.equal(sanitized.find((c) => c.id === 'chrome')?.enabled, false);
  assert.equal(sanitized.find((c) => c.id === 'payments')?.enabled, false);
  assert.equal(sanitized.find((c) => c.id === 'payments')?.locked, true);
});

test('prompt and repo plans return copy-ready output artifacts', () => {
  const repoPlan = buildPlanForCommand(COMMAND_PRESETS[2].transcript);
  const promptPlan = buildPlanForCommand(COMMAND_PRESETS[3].transcript);
  assert.equal(repoPlan.outputArtifact?.kind, 'summary');
  assert.ok((repoPlan.outputArtifact?.content ?? '').length > 40);
  assert.equal(promptPlan.outputArtifact?.kind, 'prompt');
  assert.ok((promptPlan.outputArtifact?.content ?? '').length > 40);
});

test('countCompletedSteps and getStateMeta return consistent outputs', () => {
  const stages = createIdleStages();
  assert.equal(countCompletedSteps(stages), 0);
  stages[0].status = 'completed';
  stages[1].status = 'completed';
  assert.equal(countCompletedSteps(stages), 2);
  assert.equal(getStateMeta('APPROVAL_REQUIRED').color, '#F59E0B');
  assert.equal(getStateMeta('IDLE').label, 'IDLE · READY');
});
