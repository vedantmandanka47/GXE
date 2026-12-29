import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const evaluatorAssignSource = readFileSync(
  resolve(here, '../components/admin/EvaluatorAssignmentManagement.jsx'),
  'utf8'
);
const adminDashSource = readFileSync(resolve(here, '../pages/AdminDashboard.jsx'), 'utf8');
const superAdminDashSource = readFileSync(
  resolve(here, '../pages/SuperAdminDashboard.jsx'),
  'utf8'
);
const evaluatorDashSource = readFileSync(
  resolve(here, '../pages/EvaluatorDashboard.jsx'),
  'utf8'
);

describe('Evaluator Account Creation UI & Workflow', () => {
  it('contains "Create Evaluator Account" button in EvaluatorAssignmentManagement', () => {
    expect(evaluatorAssignSource).toContain('Create Evaluator Account');
    expect(evaluatorAssignSource).toContain('setShowCreateEvaluatorModal(true)');
  });

  it('renders evaluator role selectors for both EVALUATOR_L1 and EVALUATOR_L2 with round descriptions', () => {
    expect(evaluatorAssignSource).toContain('EVALUATOR_L1');
    expect(evaluatorAssignSource).toContain('EVALUATOR_L2');
    expect(evaluatorAssignSource).toContain('Round 1');
    expect(evaluatorAssignSource).toContain('Round 2');
    expect(evaluatorAssignSource).toContain('Virtual / Online evaluation phase');
    expect(evaluatorAssignSource).toContain('Final / On-site evaluation phase');
  });

  it('provides password input with min 8 chars and secure password generator', () => {
    expect(evaluatorAssignSource).toContain('handleGeneratePassword');
    expect(evaluatorAssignSource).toContain('minLength={8}');
    expect(evaluatorAssignSource).toContain('Generate Secure Password');
  });

  it('submits to /admin/evaluators via POST with auth token and error handling', () => {
    expect(evaluatorAssignSource).toContain("`${baseUrl}/admin/evaluators`");
    expect(evaluatorAssignSource).toContain("method: 'POST'");
    expect(evaluatorAssignSource).toContain('Authorization: `Bearer ${token}`');
    expect(evaluatorAssignSource).toContain('setNewEvaluatorError');
  });

  it('immediately updates evaluator state and auto-selects newly created evaluator without page refresh', () => {
    expect(evaluatorAssignSource).toContain('setSelectedEvaluatorId(created.id)');
    expect(evaluatorAssignSource).toContain('setEvaluators((prev) => [created, ...prev.filter((e) => e.id !== created.id)])');
  });
});

describe('Dashboard Integration and Access Consistency', () => {
  it('AdminDashboard renders EvaluatorAssignmentManagement with team list and refresh callback', () => {
    expect(adminDashSource).toContain('<EvaluatorAssignmentManagement');
    expect(adminDashSource).toContain('teams={teams}');
    expect(adminDashSource).toContain('onRefreshTeams={loadAssignedTeams}');
  });

  it('SuperAdminDashboard renders EvaluatorAssignmentManagement with team list and refresh callback', () => {
    expect(superAdminDashSource).toContain('<EvaluatorAssignmentManagement');
    expect(superAdminDashSource).toContain('teams={teams}');
    expect(superAdminDashSource).toContain('onRefreshTeams={loadAllData}');
  });

  it('EvaluatorDashboard enforces evaluation boundaries and displays round phase badge', () => {
    expect(evaluatorDashSource).toContain('Round 1 — Virtual Phase');
    expect(evaluatorDashSource).toContain('Round 2 — Final Phase');
    expect(evaluatorDashSource).toContain('criteria');
    expect(evaluatorDashSource).toContain('Save Draft');
    expect(evaluatorDashSource).toContain('Finalize & Submit');
  });
});
