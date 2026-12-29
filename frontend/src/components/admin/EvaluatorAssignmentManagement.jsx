import TaskDialog from './TaskDialog';
import { Loading, usePage } from './ReviewList';
import { AccountInput, AccountSelect, FieldError } from '../common/AccountControls';
import AdminOverlay from './AdminOverlay';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Clock,
  Filter,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  AlertCircle,
  X,
  ChevronDown,
  ChevronRight,
  ShieldAlert,
  UserPlus,
  Key,
  Eye,
  EyeOff,
  Sparkles
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getApiBaseUrl } from '../../lib/api';

export default function EvaluatorAssignmentManagement({ teams = [], onRefreshTeams, dashboard = false, paged = false }) {
  const actionPending = React.useRef(false);
  const [assigning, setAssigning] = useState(false);
  const [evaluators, setEvaluators] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Creation State
  const [selectedEvaluatorId, setSelectedEvaluatorId] = useState('');
  const [selectedTeamIds, setSelectedTeamIds] = useState([]);
  const [teamSearchQuery, setTeamSearchQuery] = useState('');

  // Create Evaluator Modal State
  const [showCreateEvaluatorModal, setShowCreateEvaluatorModal] = useState(false);
  const [newEvaluatorName, setNewEvaluatorName] = useState('');
  const [newEvaluatorEmail, setNewEvaluatorEmail] = useState('');
  const [newEvaluatorRole, setNewEvaluatorRole] = useState('EVALUATOR_L1');
  const [newEvaluatorPassword, setNewEvaluatorPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [creatingEvaluator, setCreatingEvaluator] = useState(false);
  const [newEvaluatorError, setNewEvaluatorError] = useState('');

  // Assignment List Filter State
  const [roundFilter, setRoundFilter] = useState('ALL'); // 'ALL' | 'ROUND_1' | 'ROUND_2'
  const [evaluatorFilter, setEvaluatorFilter] = useState('ALL');
  const [assignmentSearchQuery, setAssignmentSearchQuery] = useState('');

  // Delete Assignment Modal State
  const [deleteTarget, setDeleteTarget] = useState(null);

  const baseUrl = getApiBaseUrl();

  const getAuthToken = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token || null;
  };

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired. Please log in again.');

      const [evalRes, assignRes] = await Promise.all([
        fetch(`${baseUrl}/admin/evaluators`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${baseUrl}/admin/evaluator-assignments`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      const evalJson = await evalRes.json();
      const assignJson = await assignRes.json();

      if (!evalJson.success) throw new Error(evalJson.message || 'Failed to fetch evaluators.');
      if (!assignJson.success) throw new Error(assignJson.message || 'Failed to fetch evaluator assignments.');

      setEvaluators(evalJson.data);
      setAssignments(assignJson.data);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load assignment data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [baseUrl]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const selectedEvaluator = useMemo(() => {
    return evaluators.find((e) => e.id === selectedEvaluatorId) || null;
  }, [evaluators, selectedEvaluatorId]);

  const handleGeneratePassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let pwd = 'Eval!';
    for (let i = 0; i < 8; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setNewEvaluatorPassword(pwd);
  };

  const creating = useRef(false);
  const [fieldErrors, setFieldErrors] = useState({});

  function validateAccount(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const errors = {};
    if (!form.elements.email.validity.valid) errors.email = 'Enter a valid email address.';
    if (newEvaluatorPassword.length < 8) errors.password = 'Enter at least 8 characters.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      form.elements[Object.keys(errors)[0]].focus();
      return;
    }
    return handleCreateEvaluator(event);
  }

  function cancelCreation() {
    if (creating.current) return;
    setShowCreateEvaluatorModal(false);
    setShowPassword(false);
    setNewEvaluatorPassword('');
    setNewEvaluatorName('');
    setNewEvaluatorEmail('');
    setNewEvaluatorRole('EVALUATOR_L1');
    setNewEvaluatorError('');
  }

  const handleCreateEvaluator = async (e) => {
    e.preventDefault();
    if (creating.current) return;
    setNewEvaluatorError('');

    const cleanEmail = newEvaluatorEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setNewEvaluatorError('Email address is required.');
      return;
    }

    if (!newEvaluatorPassword || newEvaluatorPassword.length < 8) {
      setNewEvaluatorError('Initial password must be at least 8 characters long.');
      return;
    }

    if (!['EVALUATOR_L1', 'EVALUATOR_L2'].includes(newEvaluatorRole)) {
      setNewEvaluatorError('Please select a valid evaluator role.');
      return;
    }

    creating.current = true;
    setCreatingEvaluator(true);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired. Please log in again.');

      const res = await fetch(`${baseUrl}/admin/evaluators`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: newEvaluatorName.trim() || undefined,
          email: cleanEmail,
          role: newEvaluatorRole,
          password: newEvaluatorPassword
        })
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || 'Failed to create evaluator account.');
      }

      const created = json.data;
      setEvaluators((prev) => [created, ...prev.filter((e) => e.id !== created.id)]);
      setSelectedEvaluatorId(created.id);
      setSelectedTeamIds([]);

      if (dashboard) setShowPassword(false);
      setSuccessMsg(
        dashboard ? `Account created for ${created.email}. Choose teams below.` :
        `Created evaluator account for "${created.email}" (${created.roundLabel}). You can now select teams below to assign them immediately.`
      );
      setShowCreateEvaluatorModal(false);
      setNewEvaluatorName('');
      setNewEvaluatorEmail('');
      setNewEvaluatorPassword('');
      setNewEvaluatorRole('EVALUATOR_L1');
    } catch (err) {
      setNewEvaluatorError(err.message || 'Error creating evaluator account.');
    } finally {
      creating.current = false;
      setCreatingEvaluator(false);
    }
  };

  // Handle assigning teams to the selected evaluator
  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedEvaluatorId || selectedTeamIds.length === 0) {
      setErrorMsg('Please select an evaluator and at least one team.');
      return;
    }

    if (paged && actionPending.current) return;
    actionPending.current = true;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired. Please log in again.');

      const res = await fetch(`${baseUrl}/admin/evaluator-assignments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          evaluatorId: selectedEvaluatorId,
          teamIds: selectedTeamIds,
          round: selectedEvaluator?.round
        })
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Failed to assign teams.');

      setSuccessMsg(json.message || `Successfully assigned ${selectedTeamIds.length} team(s)!`);
      setSelectedTeamIds([]);
      setAssigning(false);
      setTeamSearchQuery('');
      await loadData(true);
      if (!paged && onRefreshTeams) onRefreshTeams();
    } catch (err) {
      setErrorMsg(err.message || 'Assignment failed.');
    } finally {
      actionPending.current = false;
      setSubmitting(false);
    }
  };

  // Remove assignment
  const handleRemoveAssignment = async () => {
    if (!deleteTarget) return;

    if (paged && actionPending.current) return;
    actionPending.current = true;
    setSubmitting(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const token = await getAuthToken();
      if (!token) throw new Error('Authentication expired. Please log in again.');

      const res = await fetch(`${baseUrl}/admin/evaluator-assignments/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.message || 'Failed to remove assignment.');

      setSuccessMsg('Assignment removed successfully.');
      setDeleteTarget(null);
      await loadData(true);
      if (!paged && onRefreshTeams) onRefreshTeams();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to remove assignment.');
    } finally {
      actionPending.current = false;
      setSubmitting(false);
    }
  };

  // Teams available for assignment
  const selectableTeams = useMemo(() => {
    if (!teams || teams.length === 0) return [];
    const assignedTeamIdsForSelected = new Set(
      selectedEvaluator?.assignments?.map((a) => a.teamId) || []
    );

    return teams.filter((t) => {
      if (teamSearchQuery.trim()) {
        const q = teamSearchQuery.toLowerCase();
        const matchesName = t.name?.toLowerCase().includes(q);
        const matchesCode = t.code?.toLowerCase().includes(q);
        return matchesName || matchesCode;
      }
      return true;
    }).map((t) => ({
      ...t,
      isAssignedToCurrent: assignedTeamIdsForSelected.has(t.id)
    }));
  }, [teams, selectedEvaluator, teamSearchQuery]);

  const toggleTeamSelection = (teamId) => {
    setSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]
    );
  };

  const selectAllSelectable = () => {
    const unassigned = selectableTeams
      .filter((t) => !t.isAssignedToCurrent)
      .map((t) => t.id);
    setSelectedTeamIds(unassigned);
  };

  const clearSelection = () => {
    setSelectedTeamIds([]);
  };

  // Filtered Assignments List
  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (roundFilter !== 'ALL' && a.round !== roundFilter) return false;
      if (evaluatorFilter !== 'ALL' && a.evaluator.id !== evaluatorFilter) return false;

      if (assignmentSearchQuery.trim()) {
        const q = assignmentSearchQuery.toLowerCase();
        const matchesTeam = a.team.name.toLowerCase().includes(q) || a.team.code.toLowerCase().includes(q);
        const matchesEvaluator = a.evaluator.email.toLowerCase().includes(q) || (a.evaluator.name || '').toLowerCase().includes(q);
        return matchesTeam || matchesEvaluator;
      }

      return true;
    });
  }, [assignments, roundFilter, evaluatorFilter, assignmentSearchQuery]);

  const [choices, choicePager] = usePage(selectableTeams, [selectedEvaluatorId, teamSearchQuery], paged);
  const pendingFirst = paged ? [...filteredAssignments].sort((a, b) =>
    Number(a.evaluation?.status === 'SUBMITTED') - Number(b.evaluation?.status === 'SUBMITTED')) : filteredAssignments;
  const [progress, progressPager] = usePage(pendingFirst, [assignmentSearchQuery, roundFilter, evaluatorFilter], paged);

  const accountFields = dashboard && showCreateEvaluatorModal && (
    <>
      <AccountInput id="evaluator-name" label="Full name (optional)" type="text" required={false}
        autoComplete="off" value={newEvaluatorName} onChange={e => setNewEvaluatorName(e.target.value)} />
      <div className="space-y-1.5">
        <AccountInput id="evaluator-email" name="email" label="Email address" autoComplete="off"
          value={newEvaluatorEmail} aria-invalid={!!fieldErrors.email}
          aria-describedby={fieldErrors.email ? 'evaluator-email-error' : undefined}
          onChange={e => { setNewEvaluatorEmail(e.target.value); setFieldErrors(prev => ({ ...prev, email: '' })); }} />
        {fieldErrors.email && <FieldError id="evaluator-email-error">{fieldErrors.email}</FieldError>}
      </div>
      <AccountSelect id="evaluator-round" label="Evaluation round" required value={newEvaluatorRole}
        onChange={e => setNewEvaluatorRole(e.target.value)}>
        <option value="EVALUATOR_L1">Round 1 · Virtual</option>
        <option value="EVALUATOR_L2">Round 2 · Final</option>
      </AccountSelect>
      <div className="space-y-1.5">
        <AccountInput id="evaluator-password" name="password" label="Initial password"
          minLength={8} autoComplete="new-password" visible={showPassword} onToggle={() => setShowPassword(v => !v)}
          aria-invalid={!!fieldErrors.password} aria-describedby="password-rule" value={newEvaluatorPassword}
          onChange={e => { setNewEvaluatorPassword(e.target.value); setFieldErrors(prev => ({ ...prev, password: '' })); }} />
        <div className="flex justify-between items-center gap-2">
          {fieldErrors.password ? <FieldError id="password-rule">{fieldErrors.password}</FieldError> :
            <p id="password-rule" className="text-sm text-neutral-300">At least 8 characters</p>}
          <button type="button" className="admin-link" onClick={() => {
            handleGeneratePassword();
            setFieldErrors(prev => ({ ...prev, password: '' }));
          }}>Generate</button>
        </div>
      </div>
    </>
  );

  return (
    <div className="space-y-6 font-mono text-xs">
      {dashboard ? (
        <section className="admin-list">
          <div className="flex flex-wrap justify-between items-center gap-x-4 py-4">
            {assigning ? (
              <>
                <button type="button" className="admin-link" disabled={submitting} onClick={() => setAssigning(false)}>Back to progress</button>
                <button type="button" className="admin-link" disabled={submitting} onClick={() => { setFieldErrors({}); setShowPassword(false); setShowCreateEvaluatorModal(true); setNewEvaluatorError(''); }}>
                  Create evaluator account
                </button>
              </>
            ) : (
              <>
                <button className="admin-primary portal-primary" onClick={() => { setAssigning(true); setSuccessMsg(''); }}>Assign teams</button>
                <button className="admin-link" onClick={() => loadData(true)} disabled={refreshing || loading}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
              </>
            )}
          </div>
          {errorMsg && <p role="alert" className="text-red-400 mb-3">{errorMsg}</p>}
          {successMsg && <p role="status" className="text-accent-secondary mb-3">{successMsg}</p>}
          {loading ? (paged ? <Loading>Loading evaluator assignments…</Loading> : <p role="status">Loading evaluator assignments…</p>) : (
            assigning ? <>
              {!selectedEvaluator && <p>Evaluators by round · {evaluators.filter(e => e.role === 'EVALUATOR_L1').length} virtual round · {evaluators.filter(e => e.role === 'EVALUATOR_L2').length} final round</p>}
              <form onSubmit={handleAssign} className="py-6 space-y-4">
                <AccountSelect id="assignee" label="Evaluator" value={selectedEvaluatorId} disabled={submitting}
                    onChange={e => { setSelectedEvaluatorId(e.target.value); setSelectedTeamIds([]); }}>
                    <option value="">Choose an evaluator</option>
                    {evaluators.map(ev => <option value={ev.id} key={ev.id}>{ev.role === 'EVALUATOR_L1' ? 'Virtual' : 'Final'} · {ev.name} ({ev.email})</option>)}
                </AccountSelect>
                {selectedEvaluator && (
                  <>
                    <p>{selectedEvaluator.email} · {selectedEvaluator.assignmentsCount ?? 0} assigned</p>
                    <div className="flex flex-wrap justify-between gap-x-6 items-end">
                      <AccountInput type="search" label="Search by team or code" id="teamSearchQuery" required={false} value={teamSearchQuery} onChange={e => setTeamSearchQuery(e.target.value)} />
                      <div className="flex gap-6">
                        <button type="button" className="admin-link" disabled={submitting} onClick={selectAllSelectable}>Select all matches</button>
                        <button type="button" className="admin-link" disabled={submitting} onClick={clearSelection}>Clear</button>
                      </div>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-white/10 border-y border-white/15">
                      {!selectableTeams.length && <p className="py-4">No matching teams.</p>}
                      {choices.map(team => (
                        <label className="flex items-center gap-3 py-3 min-h-11 cursor-pointer px-2" key={team.id}>
                          <input type="checkbox" className="size-5 shrink-0 accent-accent-secondary" checked={selectedTeamIds.includes(team.id)}
                            disabled={team.isAssignedToCurrent || submitting} onChange={() => toggleTeamSelection(team.id)} />
                          <span className="flex-1 text-white">{team.name} · {team.code}</span>
                          <span className="max-w-[40%]">{team.isAssignedToCurrent ? 'Already assigned' : team.leader?.name}</span>
                        </label>
                      ))}
                    </div>
                    {choicePager}
                    <button type="submit" className="admin-primary portal-primary" disabled={submitting || !selectedTeamIds.length}>
                      {submitting ? 'Assigning…' : 'Assign selected teams (' + selectedTeamIds.length + ')'}
                    </button>
                  </>
                )}
              </form>
            </> : <>
              <div className="pt-2 flex flex-wrap justify-between items-baseline gap-2">
                <h2 className="text-xl text-white font-semibold">Review progress</h2>
                <p>{assignments.filter(a => a.evaluation?.status === 'SUBMITTED').length} of {assignments.length} finalized</p>
              </div>
              <details className="my-2">
                <summary>{assignmentSearchQuery || roundFilter !== 'ALL' || evaluatorFilter !== 'ALL' ? 'Filters applied · ' + filteredAssignments.length + ' matches' : 'Search and filter'}</summary>
                <div className="grid sm:grid-cols-3 gap-3 pb-3">
                <AccountInput type="search" label="Team or evaluator" id="assignmentSearchQuery" required={false} value={assignmentSearchQuery} onChange={e => setAssignmentSearchQuery(e.target.value)} />
                <AccountSelect label="Round" id="roundFilter" value={roundFilter} onChange={e => setRoundFilter(e.target.value)}>
                    <option value="ALL">All rounds</option><option value="ROUND_1">Virtual</option><option value="ROUND_2">Final</option>
                  </AccountSelect>
                <AccountSelect label="Evaluator" id="evaluatorFilter" value={evaluatorFilter} onChange={e => setEvaluatorFilter(e.target.value)}>
                    <option value="ALL">All evaluators</option>
                    {evaluators.map(ev => <option key={ev.id} value={ev.id}>{ev.name} ({ev.email})</option>)}
                  </AccountSelect>
                </div>
                <button className="admin-link" onClick={() => { setAssignmentSearchQuery(''); setRoundFilter('ALL'); setEvaluatorFilter('ALL'); }}>Clear filters</button>
              </details>
              {!filteredAssignments.length && <p role="status">No matching assignments.</p>}
              <ul className="divide-y divide-white/10 border-y border-white/15">
                {progress.map(a => (
                  <li key={a.id}>
                    <details name="admin-assignment" className="admin-record">
                      <summary>
                        <span>
                          <strong className="block text-white font-semibold text-base">{a.team.name}</strong>
                          {a.evaluator.name || a.evaluator.email} · {a.round === 'ROUND_1' ? 'Virtual' : 'Final'}
                        </span>
                        <span className={a.evaluation?.status === 'SUBMITTED' ? 'text-neutral-300' : 'text-amber-300'}>
                          {a.evaluation?.status === 'SUBMITTED' ? 'Finalized' : a.evaluation ? 'Draft' : 'Not started'}
                        </span>
                      </summary>
                      <div className="pb-3">
                        <p>{a.team.code} · {a.evaluator.email}</p>
                        <p>Assigned {new Date(a.createdAt).toLocaleDateString('en-GB', { dateStyle: 'medium' })}</p>
                        {a.evaluation && <p>Score {a.evaluation.totalScore}/100</p>}
                        <div className="flex gap-x-6 mt-2">
                          <button className="admin-danger" disabled={submitting} onClick={() => { setErrorMsg(''); setDeleteTarget(a); }}>Remove</button>
                        </div>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>{progressPager}
            </>
          )}
        </section>
      ) : (
        <>
      {/* NOTIFICATIONS */}
      <AnimatePresence>
        {errorMsg && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button onClick={() => setErrorMsg('')} className="p-1 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}

        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
            <button onClick={() => setSuccessMsg('')} className="p-1 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* OVERVIEW METRICS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
          <span className="text-neutral-400 uppercase tracking-wider text-[11px] block">Level 1 Evaluators</span>
          <div className="text-2xl font-bold text-accent-primary mt-1">
            {evaluators.filter((e) => e.role === 'EVALUATOR_L1').length}
          </div>
          <span className="text-[10px] text-neutral-500">Virtual Phase Panel</span>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
          <span className="text-neutral-400 uppercase tracking-wider text-[11px] block">Level 2 Evaluators</span>
          <div className="text-2xl font-bold text-accent-secondary mt-1">
            {evaluators.filter((e) => e.role === 'EVALUATOR_L2').length}
          </div>
          <span className="text-[10px] text-neutral-500">Final Phase Panel</span>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
          <span className="text-neutral-400 uppercase tracking-wider text-[11px] block">Active Assignments</span>
          <div className="text-2xl font-bold text-white mt-1">
            {assignments.length}
          </div>
          <span className="text-[10px] text-neutral-500">Team allocations</span>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-900/60 border border-neutral-800">
          <span className="text-neutral-400 uppercase tracking-wider text-[11px] block">Evaluations Completed</span>
          <div className="text-2xl font-bold text-emerald-400 mt-1">
            {assignments.filter((a) => a.evaluation?.status === 'SUBMITTED').length}
          </div>
          <span className="text-[10px] text-neutral-500">Finalized records</span>
        </div>
      </div>

      {/* ASSIGNMENT CREATION INTERFACE */}
      <div className="p-6 rounded-2xl bg-bg-surface/80 border border-border-subtle shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-accent-primary/10 border border-accent-primary/30 flex items-center justify-center text-accent-primary">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                Assign Teams to Evaluator
              </h3>
              <p className="text-neutral-400 text-[11px] mt-0.5">
                Allocate teams to Level 1 (Round 1) or Level 2 (Round 2) evaluators with automatic role-round validation.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setShowCreateEvaluatorModal(true);
                setNewEvaluatorError('');
              }}
              className="px-3.5 py-2 rounded-xl portal-primary text-white font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-accent-primary/20 transition-all text-xs cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Create Evaluator Account</span>
            </button>

            <button
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-neutral-300 hover:text-white transition-colors cursor-pointer"
              title="Refresh Evaluators"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-accent-primary' : ''}`} />
            </button>
          </div>
        </div>

        <form onSubmit={handleAssign} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Step 1: Select Evaluator */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px] block">
                  1. Select Evaluator:
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateEvaluatorModal(true);
                    setNewEvaluatorError('');
                  }}
                  className="text-[10px] text-accent-primary hover:underline font-bold flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>+ New Evaluator</span>
                </button>
              </div>
              <select
                value={selectedEvaluatorId}
                onChange={(e) => {
                  setSelectedEvaluatorId(e.target.value);
                  setSelectedTeamIds([]);
                }}
                className="w-full p-2.5 rounded-xl bg-neutral-900 border border-white/10 focus:border-accent-primary text-white outline-none"
              >
                <option value="">-- Choose an Evaluator --</option>
                {evaluators.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.email}) — [{ev.role === 'EVALUATOR_L1' ? 'L1: Round 1' : 'L2: Round 2'}] ({ev.assignmentsCount} assigned)
                  </option>
                ))}
              </select>
            </div>

            {/* Target Round Badge / Validation */}
            <div className="space-y-1.5">
              <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px] block">
                Target Evaluation Round:
              </label>
              <div className="p-2.5 rounded-xl bg-neutral-900/60 border border-white/10 flex items-center justify-between">
                <span className="text-neutral-400">
                  {selectedEvaluator
                    ? selectedEvaluator.roundLabel
                    : 'Select an evaluator above to inspect round'}
                </span>
                {selectedEvaluator && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      selectedEvaluator.role === 'EVALUATOR_L1'
                        ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30'
                        : 'bg-accent-secondary/20 text-accent-secondary border border-accent-secondary/30'
                    }`}
                  >
                    {selectedEvaluator.round}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Step 2: Select Teams */}
          {selectedEvaluator && (
            <div className="space-y-2 pt-2 border-t border-white/5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px]">
                  2. Select Teams for Assignment ({selectedTeamIds.length} selected):
                </label>

                <div className="flex items-center gap-2">
                  <div className="relative w-48 sm:w-64">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
                    <input
                      type="text"
                      placeholder="Filter teams..."
                      value={teamSearchQuery}
                      onChange={(e) => setTeamSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-3 py-1 rounded-lg bg-neutral-900 border border-white/10 text-white text-[11px] outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={selectAllSelectable}
                    className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10 text-[10px] uppercase"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-neutral-300 border border-white/10 text-[10px] uppercase"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Team Checkbox Grid / Table */}
              <div className="max-h-56 overflow-y-auto rounded-xl border border-white/10 bg-neutral-950/60 p-2 space-y-1">
                {selectableTeams.length === 0 ? (
                  <p className="text-center py-4 text-neutral-500 italic">No matching teams available.</p>
                ) : (
                  selectableTeams.map((team) => (
                    <label
                      key={team.id}
                      className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${
                        team.isAssignedToCurrent
                          ? 'opacity-40 bg-neutral-900/30 cursor-not-allowed'
                          : selectedTeamIds.includes(team.id)
                          ? 'bg-accent-primary/15 border border-accent-primary/30'
                          : 'hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          disabled={team.isAssignedToCurrent}
                          checked={selectedTeamIds.includes(team.id)}
                          onChange={() => toggleTeamSelection(team.id)}
                          className="accent-accent-primary rounded"
                        />
                        <span className="font-bold text-white">{team.name}</span>
                        <span className="text-neutral-400 font-mono text-[10px]">[{team.code}]</span>
                      </div>

                      <div className="flex items-center gap-2 text-[10px]">
                        {team.isAssignedToCurrent ? (
                          <span className="text-neutral-400 italic">Already assigned to this evaluator</span>
                        ) : (
                          <span className="text-neutral-500">
                            {team.leader?.name ? `Leader: ${team.leader.name}` : ''}
                          </span>
                        )}
                      </div>
                    </label>
                  ))
                )}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submitting || selectedTeamIds.length === 0}
                  className="px-5 py-2.5 rounded-xl portal-primary text-white font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-accent-primary/20 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Assigning Teams...'
                      : `Assign ${selectedTeamIds.length} Team(s) to ${selectedEvaluator.name}`}
                  </span>
                </button>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* ASSIGNMENTS DIRECTORY & EVALUATION PROGRESS */}
      <div className="p-6 rounded-2xl bg-bg-surface/80 border border-border-subtle shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">
              Evaluator Assignments & Progress
            </h3>
            <p className="text-neutral-400 text-[11px] mt-0.5">
              Inspect current assignment records, evaluation progress, scores, and manage reassignments.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Search Assignment */}
            <div className="relative w-40 sm:w-56">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                placeholder="Search assignments..."
                value={assignmentSearchQuery}
                onChange={(e) => setAssignmentSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-neutral-900 border border-white/10 text-white text-[11px] outline-none"
              />
            </div>

            {/* Round Filter */}
            <select
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="p-1.5 rounded-lg bg-neutral-900 border border-white/10 text-neutral-200 text-[11px] outline-none"
            >
              <option value="ALL">All Rounds</option>
              <option value="ROUND_1">Round 1 (Virtual)</option>
              <option value="ROUND_2">Round 2 (Final)</option>
            </select>

            {/* Evaluator Filter */}
            <select
              value={evaluatorFilter}
              onChange={(e) => setEvaluatorFilter(e.target.value)}
              className="p-1.5 rounded-lg bg-neutral-900 border border-white/10 text-neutral-200 text-[11px] outline-none"
            >
              <option value="ALL">All Evaluators</option>
              {evaluators.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name} ({ev.role})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Assignments Table */}
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-900/80 border-b border-white/10 text-neutral-400 text-[10px] uppercase">
                <th className="py-3 px-4">Round</th>
                <th className="py-3 px-4">Evaluator</th>
                <th className="py-3 px-4">Assigned Team</th>
                <th className="py-3 px-4">Assigned On</th>
                <th className="py-3 px-4">Evaluation Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredAssignments.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-neutral-500 italic">
                    No evaluator assignments found matching active filters.
                  </td>
                </tr>
              ) : (
                filteredAssignments.map((a) => {
                  const evalData = a.evaluation;
                  const isSubmitted = evalData?.status === 'SUBMITTED';
                  const isDraft = evalData?.status === 'DRAFT';

                  return (
                    <tr key={a.id} className="hover:bg-white/5 transition-colors">
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            a.round === 'ROUND_1'
                              ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30'
                              : 'bg-accent-secondary/20 text-accent-secondary border border-accent-secondary/30'
                          }`}
                        >
                          {a.round === 'ROUND_1' ? 'Round 1' : 'Round 2'}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-white">{a.evaluator.name}</div>
                        <div className="text-[10px] text-neutral-400">{a.evaluator.email}</div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-bold text-white">{a.team.name}</div>
                        <div className="text-[10px] text-neutral-400 font-mono">[{a.team.code}]</div>
                      </td>

                      <td className="py-3 px-4 text-neutral-400 text-[11px]">
                        {new Date(a.createdAt).toLocaleDateString()}
                      </td>

                      <td className="py-3 px-4">
                        {isSubmitted ? (
                          <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Submitted ({evalData.totalScore}/100)</span>
                          </div>
                        ) : isDraft ? (
                          <div className="flex items-center gap-1.5 text-blue-400">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Draft Saved ({evalData.totalScore} pts)</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-amber-400/80">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pending</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          onClick={() => setDeleteTarget(a)}
                          className="px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] uppercase transition-colors inline-flex items-center gap-1"
                          title="Remove assignment"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

        </>
      )}
      {paged && deleteTarget && (
        <TaskDialog
          title={'Unassign ' + deleteTarget.team.name + '?'}
          description={'This team will leave the ' + (deleteTarget.round === 'ROUND_1' ? 'virtual' : 'final') + ' round review list for ' + deleteTarget.evaluator.email + '.'}
          confirm="Remove assignment" danger submit={handleRemoveAssignment} busy={submitting}
          error={errorMsg} dismiss={() => { setDeleteTarget(null); setErrorMsg(''); }}>
          {deleteTarget.evaluation && <p className="text-amber-300">
            {deleteTarget.evaluation.status === 'SUBMITTED' ? 'The evaluator already submitted a score.' : 'An evaluation is in progress.'}
          </p>}
        </TaskDialog>
      )}
      {/* DELETE ASSIGNMENT CONFIRMATION MODAL */}
      <AnimatePresence>
        {!paged && deleteTarget && (
          <AdminOverlay dashboard={dashboard} label="Remove assignment" dismiss={() => !submitting && setDeleteTarget(null)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-2xl bg-bg-surface border border-red-500/30 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white uppercase flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-red-400" />
                  <span>Remove Team Assignment</span>
                </h3>
                <button aria-label="Close" disabled={paged && submitting} onClick={() => setDeleteTarget(null)} className="text-neutral-400 hover:text-white">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {dashboard && errorMsg && <p role="alert" className="text-red-400">{errorMsg}</p>}
              <div className="space-y-3 text-xs">
                <p className="text-neutral-300 leading-relaxed text-[11px]">
                  Are you sure you want to remove the assignment of team{' '}
                  <span className="text-white font-bold">{deleteTarget.team.name}</span> from evaluator{' '}
                  <span className="text-white font-bold">{deleteTarget.evaluator.email}</span> for{' '}
                  <span className="text-accent-primary font-bold">{deleteTarget.round}</span>?
                </p>

                {paged && <p className="text-neutral-300">This team will leave the evaluator’s assigned list.</p>}
                {deleteTarget.evaluation && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-[11px]">
                    {!dashboard && '⚠️ '}This assignment already has an associated evaluation record ({deleteTarget.evaluation.status}).
                  </div>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={paged && submitting} onClick={() => setDeleteTarget(null)}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleRemoveAssignment}
                    className="px-4 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-bold uppercase tracking-wider"
                  >
                    {submitting ? 'Removing...' : 'Confirm Remove'}
                  </button>
                </div>
              </div>
            </motion.div>
          </AdminOverlay>
        )}
      </AnimatePresence>
      {paged && showCreateEvaluatorModal && (
        <TaskDialog title="New evaluator" confirm="Create account" noValidate
          description="Use a new email address. Reusing one can change an existing account’s password and role."
          dismiss={cancelCreation} submit={validateAccount} busy={creatingEvaluator} error={newEvaluatorError}>
          {accountFields}
        </TaskDialog>
      )}
      {!paged && dashboard && showCreateEvaluatorModal && (
        <AdminOverlay dashboard label="Create evaluator account" dismiss={cancelCreation}>
          <div className="p-5 sm:p-8 text-sm text-neutral-300">
            <h2 className="text-white text-2xl font-semibold tracking-tight mb-6">Create evaluator account</h2>
            <form noValidate onSubmit={validateAccount}>
              <fieldset disabled={creatingEvaluator} className="space-y-4 min-w-0">
                {accountFields}
                {newEvaluatorError && <p role="alert" className="text-red-400">{newEvaluatorError}</p>}
                <div className="flex justify-end gap-6 pt-3">
                  <button type="button" className="min-h-11 min-w-11 hover:text-white cursor-pointer" onClick={cancelCreation}>Cancel</button>
                  <button type="submit" className="admin-primary portal-primary">{creatingEvaluator ? 'Creating…' : 'Create account'}</button>
                </div>
              </fieldset>
            </form>
          </div>
        </AdminOverlay>
      )}
      <AnimatePresence>
        {!dashboard && showCreateEvaluatorModal && (
          <AdminOverlay dashboard={dashboard} label="Create evaluator account" dismiss={() => !creatingEvaluator && setShowCreateEvaluatorModal(false)} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-2xl bg-bg-surface border border-accent-primary/30 p-6 space-y-4 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-accent-primary/10 border border-accent-primary/30 flex items-center justify-center text-accent-primary">
                    <UserPlus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                      Create Evaluator Account
                    </h3>
                    <p className="text-neutral-400 text-[10px]">
                      Account is provisioned securely and ready for immediate team assignment.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close" onClick={() => setShowCreateEvaluatorModal(false)}
                  className="p-1 text-neutral-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {newEvaluatorError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-[11px] flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{newEvaluatorError}</span>
                </div>
              )}

              <form onSubmit={handleCreateEvaluator} className="space-y-4">
                {/* Evaluator Name */}
                <div className="space-y-1">
                  <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px] block">
                    Evaluator Full Name (Optional)
                  </label>
                  <input
                    type="text"
                    aria-label="Evaluator full name" value={newEvaluatorName}
                    onChange={(e) => setNewEvaluatorName(e.target.value)}
                    placeholder="e.g. Dr. Jane Smith"
                    className="w-full p-2.5 rounded-xl bg-neutral-900 border border-white/10 text-white focus:border-accent-primary outline-none transition-colors"
                  />
                </div>

                {/* Evaluator Email */}
                <div className="space-y-1">
                  <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px] block">
                    Email Address <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    aria-label="Email address" value={newEvaluatorEmail}
                    onChange={(e) => setNewEvaluatorEmail(e.target.value)}
                    placeholder="evaluator@example.com"
                    className="w-full p-2.5 rounded-xl bg-neutral-900 border border-white/10 text-white focus:border-accent-primary outline-none transition-colors"
                  />
                </div>

                {/* Evaluator Role & Round Selector */}
                <div className="space-y-1.5">
                  <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px] block">
                    Evaluator Role & Permitted Round <span className="text-red-400">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      aria-pressed={newEvaluatorRole === 'EVALUATOR_L1'} onClick={() => setNewEvaluatorRole('EVALUATOR_L1')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        newEvaluatorRole === 'EVALUATOR_L1'
                          ? 'bg-accent-primary/15 border-accent-primary text-white shadow-md shadow-accent-primary/10'
                          : 'bg-neutral-900/60 border-white/10 text-neutral-400 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-xs">Evaluator Level 1</span>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-accent-primary/20 text-accent-primary border border-accent-primary/30">
                          Round 1
                        </span>
                      </div>
                      <p className="text-[10px] text-neutral-400 mt-1 leading-relaxed">
                        Virtual / Online evaluation phase. Evaluates code repos & project links.
                      </p>
                    </button>

                    <button
                      type="button"
                      aria-pressed={newEvaluatorRole === 'EVALUATOR_L2'} onClick={() => setNewEvaluatorRole('EVALUATOR_L2')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        newEvaluatorRole === 'EVALUATOR_L2'
                          ? 'bg-accent-secondary/15 border-accent-secondary text-white shadow-md shadow-accent-secondary/10'
                          : 'bg-neutral-900/60 border-white/10 text-neutral-400 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white text-xs">Evaluator Level 2</span>
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-accent-secondary/20 text-accent-secondary border border-accent-secondary/30">
                          Round 2
                        </span>
                      </div>
                      <p className="text-[10px] text-neutral-400 mt-1 leading-relaxed">
                        Final / On-site evaluation phase. Evaluates presentation & final execution.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Password Field */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-neutral-300 font-semibold uppercase tracking-wider text-[10px] block">
                      Initial Password <span className="text-red-400">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="text-[10px] text-accent-primary hover:underline flex items-center gap-1 font-bold cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>Generate Secure Password</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      aria-label="Initial password" value={newEvaluatorPassword}
                      onChange={(e) => setNewEvaluatorPassword(e.target.value)}
                      placeholder="Min 8 characters..."
                      className="w-full p-2.5 pr-10 rounded-xl bg-neutral-900 border border-white/10 text-white focus:border-accent-primary outline-none transition-colors"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-white"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-neutral-500">
                    The evaluator will use this email & password to sign in via the standard login screen.
                  </p>
                </div>

                {/* Modal Action Buttons */}
                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setShowCreateEvaluatorModal(false)}
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingEvaluator}
                    className="px-5 py-2 rounded-xl portal-primary text-white font-bold uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-accent-primary/20 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {creatingEvaluator ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Create & Select Evaluator</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </AdminOverlay>
        )}
      </AnimatePresence>
    </div>
  );
}
