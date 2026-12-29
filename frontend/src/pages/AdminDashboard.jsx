import { AccountInput, AccountSelect } from '../components/common/AccountControls';
import AdminOverlay from '../components/admin/AdminOverlay';
import React, { useEffect, useRef, useState } from 'react';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import MemberManagement from '../components/admin/MemberManagement';
import EvaluatorAssignmentManagement from '../components/admin/EvaluatorAssignmentManagement';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getApiBaseUrl } from '../lib/api';
import './TeamDashboard.css';
import './AdminDashboard.css';

const links = [['/admin', 'Teams'], ['/admin?view=members', 'Members'], ['/admin?view=evaluators', 'Evaluators']];
const labels = { PENDING: 'Pending', SELECTED: 'Selected', REJECTED: 'Rejected', FINAL_ROUND_READY: 'Final round' };
const colors = { PENDING: 'text-amber-300', SELECTED: 'text-accent-secondary', REJECTED: 'text-red-400', FINAL_ROUND_READY: 'text-emerald-300' };
const quiet = 'min-w-11 min-h-11 inline-flex items-center text-sm text-neutral-300 hover:text-white hover:underline cursor-pointer disabled:opacity-60';

function statusOf(team) {
  return team.selectionStatus || (team.finalSelected ? 'FINAL_ROUND_READY' : team.superAdminRejected ? 'REJECTED' : team.adminSelected ? 'SELECTED' : 'PENDING');
}

async function request(path, signal, payload) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in again.');
  const headers = { Authorization: 'Bearer ' + session.access_token };
  if (payload) headers['Content-Type'] = 'application/json';
  const timeout = AbortSignal.timeout(30000);
  const res = await fetch(getApiBaseUrl() + '/admin/teams' + path, {
    headers, method: payload ? 'POST' : 'GET', body: JSON.stringify(payload),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  const json = await res.json();
  if (!res.ok || !json.success) throw new Error(json.message || 'Request unsuccessful.');
  return json.data;
}

function TeamDetails({ id, onSaved, onBusy }) {
  const [team, setTeam] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [copy, setCopy] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setError('');
    request('/' + id, controller.signal).then(result => {
      if (result?.team?.id !== id) throw new Error();
      if (!controller.signal.aborted) setTeam(result.team);
    }).catch(() => {
      if (!controller.signal.aborted) setError('We couldn’t load team details.');
    });
    return () => controller.abort();
  }, [id, attempt]);

  async function save(reject) {
    if (inFlight.current) return;
    const selected = !team.adminSelected;
    if (!reject && !window.confirm((selected ? 'Select ' : 'Deselect ') + team.name + '?')) return;
    inFlight.current = true;
    setSaving(true);
    onBusy(true);
    setError('');
    try {
      const path = '/' + id + (reject ? '/reject' : '/select');
      const payload = reject ? { reason: reason || 'Team rejected by administrator' } : { selected };
      await request(path, null, payload);
      onSaved(team.name + (reject ? ' rejected.' : selected ? ' selected.' : ' deselected.'));
    } catch (err) {
      setError(err.name === 'Error' ? err.message : 'We couldn’t confirm this change. Please check the team status before trying again.');
    } finally {
      inFlight.current = false;
      setSaving(false);
      onBusy(false);
    }
  }

  if (!team) return error ? (
    <div role="alert">{error} <button className="admin-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
  ) : <p role="status" className="py-4">Loading team details…</p>;

  return (
    <div className="py-4 text-sm leading-relaxed">
      <p className={colors[statusOf(team)]}>{labels[statusOf(team)]} · {team.code}</p>
      <h2 className="text-2xl font-semibold mt-1">{team.name}</h2>
      <p className="text-neutral-300 mt-1">Virtual round · {team.problemStatementId || team.submission?.problemStatementId || 'No submission'}</p>
      <div className="flex flex-wrap gap-x-6 items-center">
        {[['GitHub', team.githubUrl || team.submission?.githubUrl], ['Watch video', team.driveUrl || team.submission?.driveUrl]].map(([label, url]) =>
          /^https?:\/\//i.test(url) && <a className="admin-link" key={label} href={url} target="_blank" rel="noopener noreferrer">{label}</a>
        )}
      </div>
      {(team.finalSelected || team.finalSubmission) && <>
        <p className="text-neutral-300 mt-1">Final round · {team.finalSubmission?.problemStatementId || 'No submission'}</p>
        <div className="flex flex-wrap gap-x-6 items-center">
          {[['GitHub', team.finalSubmission?.githubUrl], ['Watch video', team.finalSubmission?.driveUrl]].map(([label, url]) =>
            /^https?:\/\//i.test(url) && <a className="admin-link" key={label} href={url} target="_blank" rel="noopener noreferrer">{label}</a>
          )}
        </div>
      </>}
      <div className="flex flex-wrap gap-x-6 items-center">
        <button className="admin-link" onClick={async () => {
          try {
            await navigator.clipboard.writeText(team.code);
            setCopy('Code copied.');
          } catch {
            setCopy('Select the code above to copy it manually.');
          }
        }}>Copy code</button>
        {copy && <span role="status">{copy}</span>}
      </div>
      {team.selectedByAdmin && <p>Selected by {team.selectedByAdmin.email}</p>}
      {team.rejectedByAdmin && <p>Rejected by {team.rejectedByAdmin.email} {team.rejectedAt && new Date(team.rejectedAt).toLocaleString()}</p>}
      {team.superAdminRejected && team.rejectionReason && <p className="text-red-400">{team.rejectionReason}</p>}
      <details className="border-y border-white/15 my-4">
        <summary>Members and registration ({team.members?.length || 0})</summary>
        {team.createdAt && <p>Registered {new Date(team.createdAt).toLocaleDateString('en-GB', { dateStyle: 'medium' })}</p>}
        {team.leader && <p>Led by {[team.leader.name, team.leader.email, team.leader.college].filter(Boolean).join(' · ')}</p>}
        <ul className="divide-y divide-white/10">
          {team.members?.map(({ id, role, registration: member }) => (
            <li key={id} className="py-3 text-neutral-300">
              <p className="font-semibold text-white">{member.name} · {role === 'LEADER' ? 'Leader' : 'Member'}</p>
              <p>{[member.email, member.mobileNumber].filter(Boolean).join(' · ')}</p>
              <p>{[member.enrollmentNumber, member.branch, member.college].filter(Boolean).join(' · ')}</p>
              {member.verificationStatus && <p className={colors[member.verificationStatus]}>ID verification {member.verificationStatus.toLowerCase()}</p>}
            </li>
          ))}
        </ul>
      </details>
      {error && <p role="alert" className="text-red-400 mb-3">{error}</p>}
      {rejecting ? (
        <div className="border-t border-white/15 pt-4">
          <h3 className="text-lg font-semibold">Reject {team.name}?</h3>
          <div className="my-3">
            <AccountInput id="team-rejection" label="Reason for rejection" multiline autoFocus required={false}
              disabled={saving} value={reason} onChange={e => setReason(e.target.value)} />
          </div>
          <div className="flex gap-6">
            <button className={quiet} disabled={saving} onClick={() => { setRejecting(false); setError(''); }}>Cancel</button>
            <button className="admin-danger" disabled={saving} onClick={() => save(true)}>{saving ? 'Rejecting…' : 'Confirm rejection'}</button>
          </div>
        </div>
      ) : (
        <div className="flex gap-6">
          <button className="admin-primary portal-primary" disabled={saving} onClick={() => save(false)}>
            {saving ? 'Saving…' : team.adminSelected ? 'Deselect team' : 'Select team'}
          </button>
          {!team.superAdminRejected && <button className="admin-danger" disabled={saving} onClick={() => { setError(''); setRejecting(true); }}>Reject team</button>}
        </div>
      )}
    </div>
  );
}

function Teams({ teams, busy, setBusy, onSaved, query, setQuery, filter, setFilter }) {
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(10);
  const statusMatches = (team, key) => key === 'ALL' || statusOf(team) === key || (key === 'SELECTED' && statusOf(team) === 'FINAL_ROUND_READY');
  const matches = teams.filter(t => statusMatches(t, filter) &&
    [t.name, t.code, t.leader?.name, t.leader?.email, t.selectedByAdmin?.email, t.rejectedByAdmin?.email]
      .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())));
  if (!teams.length) return <p role="status" className="py-6">No teams to review yet.</p>;
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,44%)] sm:grid-cols-[1fr_13rem] gap-3 py-5">
        <AccountInput id="team-search" label="Search teams" type="search" required={false} title="Search by team, code, leader or admin email" value={query} onChange={e => { setQuery(e.target.value); setLimit(10); }} />
        <AccountSelect id="team-status" label="Team status" value={filter} onChange={e => { setFilter(e.target.value); setLimit(10); }}>
          {['ALL','PENDING','SELECTED','REJECTED'].map(key => (
            <option key={key} value={key}>{labels[key] || 'All teams'} ({teams.filter(team => statusMatches(team, key)).length})</option>
          ))}
        </AccountSelect>
      </div>
      <p role="status" className="sr-only">{matches.length} matching teams</p>
      {!matches.length && <div>No matching teams. <button className="admin-link" onClick={() => { setQuery(''); setFilter('ALL'); }}>Clear filters</button></div>}
      <ul className="divide-y divide-white/10 border-y border-white/15">
        {matches.slice(0, limit).map(t => {
          const status = statusOf(t);
          return (
            <li key={t.id}>
              <button className="w-full text-left cursor-pointer flex justify-between items-center gap-4 py-4 text-sm group"
                aria-haspopup="dialog" onClick={() => setOpen(t)}>
                <span>
                  <strong className="block font-semibold text-base">{t.name}</strong>
                  <span className="text-neutral-400">{t.code} · {t.membersCount ?? t.members?.length} of 6 members</span>
                </span>
                <span className="flex shrink-0 items-center gap-4 sm:gap-6">
                  <span className={status === 'PENDING' ? 'text-amber-300' : 'text-neutral-300'}>{labels[status]}</span>
                  <span aria-hidden="true" className="size-2 mr-1 -rotate-45 border-b border-r border-neutral-300 sm:hidden" />
                  <span className="hidden sm:block w-14 text-right text-accent-secondary group-hover:underline">{status === 'PENDING' ? 'Review' : 'View'}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {matches.length > limit && <button className="admin-link" onClick={() => setLimit(n => n + 10)}>Show more teams</button>}
      {open && (
        <AdminOverlay dashboard label={'Review ' + open.name} dismiss={() => { if (!busy) setOpen(null); }}>
          <div className="p-5 sm:p-7">
            <button className={quiet} disabled={busy} onClick={() => setOpen(null)}>Back to teams</button>
            <TeamDetails id={open.id} onBusy={setBusy} onSaved={message => { setOpen(null); onSaved(message); }} />
          </div>
        </AdminOverlay>
      )}
    </>
  );
}

export default function AdminDashboard() {
  const { user, appUser, isSuperAdmin, signOut } = useAuth();
  const view = new URLSearchParams(window.location.search).get('view');
  const current = links.find(([url]) => url === '/admin?view=' + view) || links[0];
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const members = current === links[1];
  const evaluators = current === links[2];
  const loadAssignedTeams = () => setRevision(value => value + 1);

  useEffect(() => {
    if (members) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError('');
    request('', signal).then(data => {
      if (!Array.isArray(data)) throw new Error();
      if (!signal.aborted) setTeams([...data].sort((a, b) => Number(statusOf(b) === 'PENDING') - Number(statusOf(a) === 'PENDING')));
    }).catch(() => {
      if (!signal.aborted) setError('We couldn’t load the team directory.');
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [members, revision]);

  async function logout() {
    if (!window.confirm('Sign out?')) return;
    setBusy(true);
    try { await signOut(); }
    catch { setMessage('Could not sign out. Please try again.'); setBusy(false); }
  }

  return (
    <div className="admin-workspace keyboard-focus-zone relative flex flex-col min-h-[calc(100svh-65px)] bg-bg-base text-white">
      <GlobalPageBackground />
      <header className="relative z-10 bg-bg-base/90 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <BrandLogo className="min-h-11" />
          <div className="flex items-center gap-5">
            <span className="hidden sm:block text-sm text-neutral-300 break-all">{appUser?.email || user?.email}</span>
            <button className={quiet} disabled={busy} onClick={logout}>Sign out</button>
          </div>
        </div>
      </header>
      <DashboardLayout current={current[0]} links={isSuperAdmin ? [...links, ['/superadmin','Super admin']] : links}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-6 mb-1">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{members ? 'Members' : evaluators ? 'Evaluators' : 'Teams'}</h1>
          {!members && !evaluators && <button className={quiet} disabled={loading || busy} onClick={() => { setMessage(''); loadAssignedTeams(); }}>Refresh</button>}
          {!members && !evaluators && !error && !loading && <p className="w-full text-sm text-neutral-300">{teams.filter(t => statusOf(t) === 'PENDING').length} of {teams.length} pending review</p>}
        </div>
        {message && <p role="status" className="text-accent-secondary mt-4">{message}</p>}
        {error && <div role="alert" className="mt-5">{error} <button className="admin-link" onClick={loadAssignedTeams}>Try again</button></div>}
        {members ? <MemberManagement dashboard /> : evaluators ? (
          <EvaluatorAssignmentManagement dashboard teams={teams} onRefreshTeams={loadAssignedTeams} />
        ) : loading ? (
          <div role="status" className="py-6 text-neutral-300">Loading teams…
            <div aria-hidden="true" className="team-loading-track mt-4 h-0.5 overflow-hidden bg-white/10"><div className="w-1/3 h-full bg-accent-secondary" /></div>
          </div>
        ) : !error && <Teams teams={teams} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} busy={busy} setBusy={setBusy} onSaved={text => { setMessage(text); loadAssignedTeams(); }} />}
      </DashboardLayout>
    </div>
  );
}
