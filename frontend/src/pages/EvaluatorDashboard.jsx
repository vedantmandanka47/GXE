import { periodMessage, showIST } from '../lib/evaluationPeriod';
import { parseVideoLink } from '../lib/videoLink';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { Play } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getApiBaseUrl } from '../lib/api';
import './TeamDashboard.css';

const quiet = 'inline-flex items-center justify-center min-w-11 min-h-11 text-sm text-neutral-300 hover:text-white hover:underline cursor-pointer disabled:opacity-60';
const link = 'inline-flex items-center justify-center min-w-11 min-h-11 text-sm text-accent-secondary hover:underline cursor-pointer disabled:opacity-60';
const primary = 'inline-flex items-center justify-center min-h-11 text-sm font-semibold rounded-xl px-5 portal-primary text-white cursor-pointer disabled:opacity-60';
const field = 'min-h-11 rounded-xl border border-neutral-500 bg-surface-1 px-3 text-white';
const labels = { ALL: 'All teams', PENDING: 'Not started', DRAFT: 'Draft', SUBMITTED: 'Finalized' };

async function request(path, signal, payload) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in again.');
  const headers = { Authorization: 'Bearer ' + session.access_token };
  if (payload) headers['Content-Type'] = 'application/json';
  const timeout = AbortSignal.timeout(30000);
  const res = await fetch(getApiBaseUrl() + '/evaluator/' + path, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    method: payload ? 'POST' : 'GET',
    headers,
    body: JSON.stringify(payload)
  });
  const json = await res.json();
  if (!res.ok || !json.success) throw Object.assign(new Error(json.message || 'Request failed'), { period: json.period });
  return json.data;
}

function Loading({ children }) {
  return (
    <div role="status" className="py-6 text-sm text-neutral-300">
      {children}
      <div aria-hidden="true" className="team-loading-track mt-4 h-0.5 overflow-hidden bg-white/10">
        <div className="w-1/3 h-full bg-accent-secondary" />
      </div>
    </div>
  );
}

const GithubIcon = ({ className = "w-3.5 h-3.5" }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

function reviewUrl(team) {
  return '/evaluator?review=' + encodeURIComponent(team.id);
}

function Materials({ project }) {
  const video = parseVideoLink(project?.driveUrl);
  const links = [
    ['GitHub', project?.githubUrl, GithubIcon],
    ['Watch video', video?.href, Play, video?.host]
  ].filter(([, url]) => /^https?:\/\//i.test(url));
  return (
    <div className="flex flex-wrap items-center gap-3 py-5">
      {links.map(([title, url, Icon, host]) => (
        <a key={title} href={url} target="_blank" rel="noopener noreferrer"
          className="inline-flex max-w-full min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-surface-1 hover:border-accent-secondary px-4 font-semibold text-sm">
          <Icon className="size-5 shrink-0" />
          <span className="min-w-0 py-1">
            {title}
            {host && <span className="block break-all text-xs font-normal text-neutral-300">{host}</span>}
          </span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
      {!links.length && <span className="text-amber-300 text-sm">No submission links available</span>}
    </div>
  );
}

function Assignments({ items, period }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const statusOf = item => item.evaluation?.status || 'PENDING';
  const matches = items.filter(item => {
    const { team } = item;
    return (filter === 'ALL' || statusOf(item) === filter) &&
      [team.name, team.code, team.submission?.problemStatementId].some(value =>
        value?.toLowerCase().includes(query.trim().toLowerCase()));
  });

  if (!items.length) return <p className="mt-6 text-neutral-300">No teams have been assigned to you for this round.</p>;

  return (
    <section aria-label="Team assignments">
      <p className={'my-4 text-sm ' + (period.status === 'OPEN' ? 'text-accent-secondary' : 'text-amber-300')}>
        {periodMessage(period)}
      </p>
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3 py-5">
        <div className="flex flex-wrap gap-x-4 sm:gap-x-6" role="group" aria-label="Filter by evaluation status">
          {Object.entries(labels).map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}
              className={quiet + ' gap-1.5 border-b-2 ' + (filter === key ? 'border-accent-secondary text-white font-semibold' : 'border-transparent')}>
              {label} <span className="tabular-nums">{key === 'ALL' ? items.length : items.filter(item => statusOf(item) === key).length}</span>
            </button>
          ))}
        </div>
        <label className="text-sm text-neutral-300">
          Search by team, code or problem ID
          <input type="search" value={query} onChange={e => setQuery(e.target.value)}
            className={field + ' block mt-1 w-full xl:w-80 text-base'} />
        </label>
      </div>
      <p role="status" className="sr-only">{matches.length} matching teams</p>
      {!matches.length && (
        <div className="border-t border-white/15 pt-6">
          <p>No teams match your filters.</p>
          <button className={link} onClick={() => { setFilter('ALL'); setQuery(''); }}>Clear filters</button>
        </div>
      )}
      <ul className="divide-y divide-white/10 border-y border-white/15">
        {matches.map(({ team, evaluation, assignmentId }) => {
          const status = evaluation?.status || 'PENDING';
          const locked = period.status !== 'OPEN' || team.selectionLocked;
          return (
            <li key={assignmentId} className="grid sm:grid-cols-[1fr_9rem_11rem] items-center gap-x-4 gap-y-2 py-5">
              <div>
                <h2 className="font-semibold text-lg tracking-tight">{team.name}</h2>
                <p className="text-sm text-neutral-400 mt-1">
                  <span className="font-mono">{team.code}</span> · {team.submission?.problemStatementId || 'No problem ID'}
                </p>
              </div>
              <p className={'text-sm ' + (!team.submission ? 'text-red-400' : status === 'DRAFT' ? 'text-amber-300' : 'text-neutral-300')}>
                {!team.submission && <span className="block">No submission</span>}
                {labels[status]}{evaluation?.totalScore != null && ' · ' + evaluation.totalScore + '/100'}
              </p>
              <a href={reviewUrl(team)} className={link + ' justify-self-start sm:justify-self-end font-semibold'}>
                {locked ? 'View evaluation' : status === 'SUBMITTED' ? 'Review score' : evaluation ? 'Continue evaluation' : 'Start evaluation'}
                <span className="sr-only"> for {team.name}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ScoreSheet({ data, items, onSaved, savingRef, dirtyRef }) {
  const { team, evaluation } = data;
  const [rubric, setRubric] = useState({ items: data.criteria, revision: data.criteriaRevision });
  const criteria = rubric.items;
  const maximum = criteria.reduce((sum, item) => sum + item.maxScore, 0);
  const index = items.findIndex(item => item.team.id === team.id);
  const [period, setPeriod] = useState(data.period);
  const [revising, setRevising] = useState(false);
  const finalized = evaluation?.status === 'SUBMITTED';
  const closed = period.status !== 'OPEN';
  const locked = closed || (finalized && !revising);
  const [scores, setScores] = useState(evaluation?.scores || {});
  const [feedback, setFeedback] = useState(evaluation?.feedback || '');
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [showMissing, setShowMissing] = useState(false);
  const dirty = feedback !== (evaluation?.feedback || '') ||
    criteria.some(({ key }) => String(scores[key] ?? '') !== String(evaluation?.scores?.[key] ?? ''));

  useEffect(() => {
    dirtyRef.current = dirty;
    if (!dirty && !saving) return;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving, dirtyRef]);

  // A timeout only requests a fresh decision. The browser never decides whether scoring is open.
  useEffect(() => {
    if (period.status === 'SELECTED') return;
    const controller = new AbortController();
    let timer;
    async function check() {
      try {
        const result = await request('teams/' + team.id, controller.signal);
        if (!controller.signal.aborted) {
          if (closed && result.period.status === 'OPEN') setError('');
          setRubric({ items: result.criteria, revision: result.criteriaRevision });
          setPeriod(result.period);
        }
      } catch {
        if (!controller.signal.aborted) timer = setTimeout(check, 15000);
      }
    }
    const boundary = period.status === 'OPEN' ? period.endsAt : period.status === 'BEFORE' ? period.startsAt : null;
    const delay = boundary ? Date.parse(boundary) - Date.parse(period.serverTime) : 60000;
    timer = setTimeout(check, Math.max(500, Math.min(delay, 60000)));
    window.addEventListener('focus', check);
    return () => {
      controller.abort();
      clearTimeout(timer);
      window.removeEventListener('focus', check);
    };
  }, [team.id, period, closed]);

  const valid = {};
  const issues = {};
  for (const { key, maxScore } of criteria) {
    const raw = String(scores[key] ?? '').trim();
    if (!raw) {
      if (showMissing) issues[key] = 'Enter a score to finalize.';
    } else if (!/^(?:\d+\.?\d*|\.\d+)$/.test(raw) || Number(raw) > maxScore) {
      issues[key] = 'Enter a number from 0 to ' + maxScore + '.';
    } else {
      valid[key] = Number(raw);
    }
  }
  const remaining = criteria.length - Object.keys(valid).length;
  const total = locked && !dirty ? (evaluation?.totalScore ?? '—') : Number(Object.values(valid).reduce((sum, n) => sum + n, 0).toFixed(2));

  async function save(finalize) {
    if (locked || savingRef.current) return;
    if (finalize) setShowMissing(true);
    const first = criteria.find(({ key }) => valid[key] == null && (finalize || String(scores[key] ?? '').trim()));
    if (first) {
      document.getElementById('score-' + first.key).focus();
      return;
    }
    if (finalize && !window.confirm('Finalize ' + team.name + ' with ' + total + '/' + maximum + '? You can revise this score while evaluation is open and the team is unlocked.')) return;
    if (!finalize && finalized && !window.confirm('Return this score to draft? It will no longer count as finalized.')) return;
    savingRef.current = true;
    setSaving(finalize ? 'finalize' : 'draft');
    setSaved('');
    setError('');
    try {
      const result = await request('teams/' + team.id + (finalize ? '/finalize' : '/draft'), null, { scores: valid, feedback, criteriaRevision: rubric.revision });
      if (result?.status !== (finalize ? 'SUBMITTED' : 'DRAFT')) throw new Error('Refresh to check the latest status.');
      setScores(result.scores || {});
      setFeedback(result.feedback || '');
      setShowMissing(false);
      setRevising(false);
      onSaved(result);
      setSaved(finalize ? 'Evaluation finalized.' : 'Draft saved. You can return to it later.');
    } catch (err) {
      if (err.period) {
        setPeriod(err.period);
        setError(err.message + ' Your changes were not saved. Your entries are still visible below.');
        return;
      }
      setError('We couldn’t confirm the save. Your entries are still here. ' + (err.name === 'Error' ? err.message : 'Please try again.'));
    } finally {
      savingRef.current = false;
      setSaving('');
    }
  }

  return (
    <section aria-labelledby="team-name">
      <nav className="flex items-center justify-between gap-3 text-sm mb-3" aria-label="Assigned teams">
        {index > 0 ? <a className={link} href={reviewUrl(items[index - 1].team)}>Previous</a> : <span className="text-neutral-400">Previous</span>}
        <span className="text-neutral-300">Team {index + 1} of {items.length}</span>
        {index + 1 < items.length ? <a className={link} href={reviewUrl(items[index + 1].team)}>Next team</a> : <a className={link} href="/evaluator">All teams</a>}
      </nav>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight" id="team-name">{team.name}</h1>
          <p className="mt-2 text-sm text-neutral-300">{team.code} · {team.submission?.problemStatementId || 'No problem ID'}</p>
        </div>
        <Materials project={team.submission} />
      </div>
      <div className="flex flex-wrap gap-x-4 items-center justify-between mb-4">
        <p className={'text-sm ' + (closed ? 'text-amber-300' : 'text-accent-secondary')}>{periodMessage(period)}</p>
        {!closed && finalized && !revising &&
          <button className={link} onClick={() => { setRevising(true); setSaved(''); }}>Revise score</button>}
      </div>
      {closed && dirty && !error && <p role="alert" className="text-amber-300 mb-3">Scoring closed while you were editing. Your entries are visible below and have not been saved.</p>}
      {closed && error && <p role="alert" className="text-red-400 text-sm mb-3">{error}</p>}
      <div className="sticky top-0 z-10 mt-3 flex items-center justify-between gap-3 py-4 border-y border-white/15 bg-bg-base">
        <div>
          <h2 className="text-lg font-semibold">{locked && finalized && !dirty ? 'Final score' : 'Scoring criteria'}</h2>
          <p className={'text-sm ' + (locked ? 'text-neutral-300' : remaining || dirty ? 'text-amber-300' : 'text-accent-secondary')}>
            {locked ? dirty ? 'Unsaved · Read-only' : closed ? labels[evaluation?.status || 'PENDING'] + ' · Read-only' : 'Finalized' : remaining ? remaining + ' left to score' : 'All criteria scored'}
            {!locked && (dirty ? ' · Unsaved' : finalized ? ' · Revising' : evaluation ? ' · Draft' : '')}
          </p>
        </div>
        <output className="tabular-nums text-3xl font-semibold" aria-label="Total score">{total}<span className="text-base text-neutral-400"> / {maximum}</span></output>
      </div>
      {finalized && evaluation.submittedAt && <p className="mt-4 text-sm text-neutral-300">Last finalized {showIST(evaluation.submittedAt)}</p>}
      {criteria.map(({ key, label, description, maxScore }) => (
        <div key={key} className="grid break-words grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:gap-x-10 gap-y-1.5 items-center py-5 border-b border-white/10">
          {locked ? <h3 className="font-semibold">{label}</h3> : <label htmlFor={'score-' + key} className="font-semibold">{label}</label>}
          <div className="flex gap-2 items-center sm:row-span-2 tabular-nums">
            {locked ? <strong className="max-w-24 break-all">{scores[key] === '' ? '—' : scores[key] ?? '—'}</strong> : (
              <input id={'score-' + key} inputMode="decimal" type="text" autoComplete="off"
                aria-invalid={!!issues[key]} aria-describedby={'hint-' + key + ' max-' + key + (issues[key] ? ' issue-' + key : '')}
                disabled={!!saving} value={scores[key] ?? ''}
                onChange={e => { setScores({ ...scores, [key]: e.target.value }); setSaved(''); }}
                className={field + ' w-[4.5rem] text-center scroll-mt-28 aria-invalid:border-red-400'} />
            )}
            <span className="text-neutral-300 text-sm" id={'max-' + key}>/ {maxScore}</span>
          </div>
          <p className="col-span-2 sm:col-span-1 text-neutral-300 text-sm leading-relaxed" id={'hint-' + key}>{description}</p>
          {issues[key] && <p className="col-span-2 text-sm text-red-400" role="alert" id={'issue-' + key}>{issues[key]}</p>}
        </div>
      ))}
      <div className="py-5">
        {locked ? (
          <>
            <h3 className="font-semibold">Feedback</h3>
            <p className="mt-2 whitespace-pre-wrap text-neutral-300">{feedback || 'No feedback provided.'}</p>
          </>
        ) : (
          <label className="font-semibold">Feedback <span className="font-normal text-sm text-neutral-400">(optional)</span>
            <textarea className={field + ' mt-2 block w-full py-3 font-normal scroll-mt-28'} rows={3}
              value={feedback} disabled={!!saving} onChange={e => { setFeedback(e.target.value); setSaved(''); }} />
          </label>
        )}
      </div>
      {!closed && error && <p role="alert" className="text-red-400 text-sm mb-3">{error}</p>}
      {saved && <p role="status" className="text-accent-secondary mb-3">{saved}</p>}
      {!locked && (
        <>
          <p className="text-sm text-neutral-300 mb-3">You can revise your score while evaluation is open and the team is unlocked.</p>
          <div className="flex flex-wrap justify-end gap-x-6 gap-y-2">
            <button disabled={!!saving} className={link} onClick={() => save(false)}>{saving === 'draft' ? 'Saving…' : finalized ? 'Return to draft' : 'Save Draft'}</button>
            <button disabled={!!saving} className={primary} onClick={() => save(true)}>{saving === 'finalize' ? 'Submitting…' : 'Finalize & Submit'}</button>
          </div>
        </>
      )}
    </section>
  );
}

export default function EvaluatorDashboard() {
  const { user, role, signOut } = useAuth();
  const [items, setItems] = useState([]);
  const [profile, setProfile] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const savingRef = useRef(false);
  const dirtyRef = useRef(false);
  const params = new URLSearchParams(window.location.search);
  const teamId = params.get('review');
  const personal = !teamId && params.get('view') === 'profile';
  const round = role === 'EVALUATOR_L1' ? 'Round 1 — Virtual Phase' : 'Round 2 — Final Phase';
  const current = teamId ? '/evaluator?review=' + encodeURIComponent(teamId) : personal ? '/evaluator?view=profile' : '/evaluator';

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError('');
    async function load() {
      try {
        const [account, teams, review] = await Promise.all([
          request('profile', signal), request('teams', signal),
          teamId ? request('teams/' + encodeURIComponent(teamId), signal) : null
        ]);
        if (signal.aborted) return;
        if (!Array.isArray(teams) || !account) throw new Error();
        if (teamId && (review?.team?.id !== teamId || !review.criteria?.length ||
          !teams.some(item => item.team.id === teamId))) throw new Error();
        setProfile(account);
        setItems(teams);
        setSheet(review);
      } catch {
        if (!signal.aborted) setError(teamId ? 'We couldn’t load this evaluation.' : 'We couldn’t load your assignments.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    load();
    return () => controller.abort();
  }, [refresh, teamId]);

  async function logout() {
    if (savingRef.current || !window.confirm(dirtyRef.current ? 'Sign out and discard unsaved changes?' : 'Sign out?')) return;
    setLeaving(true);
    try {
      await signOut();
    } catch {
      setLeaving(false);
      setLogoutError(true);
    }
  }

  const completed = items.filter(item => item.evaluation?.status === 'SUBMITTED').length;
  const links = [['/evaluator?view=profile', 'My profile'], ['/evaluator', 'Assignments']];
  if (teamId) links.push([current, 'Evaluation']);
  return (
    <div className="keyboard-focus-zone min-h-[calc(100svh-65px)] flex flex-col bg-bg-base text-white relative"
      onClickCapture={event => {
        const anchor = event.target.closest('a');
        if (anchor && anchor.target !== '_blank' && (savingRef.current || anchor.href === window.location.href)) event.preventDefault();
      }}>
      <GlobalPageBackground />
      <header className="relative z-10 bg-bg-base/90 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <BrandLogo className="min-h-11" />
          <div className="flex items-center gap-7">
            <span className="hidden sm:block text-sm text-neutral-300 break-all">{user?.email}</span>
            <button className={quiet} disabled={leaving} onClick={logout}>{leaving ? 'Signing out…' : 'Sign out'}</button>
          </div>
        </div>
      </header>
      <DashboardLayout current={current} links={links}>
        {logoutError && <p role="alert">Could not sign out. Please try again.</p>}
        {!personal && <div className="flex items-center justify-between gap-3 min-h-11 text-sm text-neutral-300">
          <p>{round}</p>
          {!teamId && <button disabled={loading} className={quiet} onClick={() => setRefresh(n => n + 1)}>Refresh</button>}
        </div>}
        {loading ? <Loading>{teamId ? 'Loading evaluation…' : 'Loading your assignments…'}</Loading> : error ? (
          <div role="alert" className="mt-4">
            <p>{error}</p>
            <button className={link} onClick={() => setRefresh(n => n + 1)}>Try again</button>
          </div>
        ) : sheet ? (
          <ScoreSheet data={sheet} items={items} savingRef={savingRef} dirtyRef={dirtyRef}
            onSaved={evaluation => setSheet({ ...sheet, evaluation })} />
        ) : personal ? (
          <section>
            <div className="flex items-center justify-between gap-4">
              <h1 className="text-3xl font-bold tracking-tight">My profile</h1>
              {!teamId && <button disabled={loading} className={quiet} onClick={() => setRefresh(n => n + 1)}>Refresh</button>}
            </div>
            <dl className="divide-y divide-white/10 my-5 max-w-xl">
              {[['Email', profile.email || user?.email], ['Role', role === 'EVALUATOR_L1' ? 'Virtual round evaluator' : 'Final round evaluator'],
                ['Assigned teams', items.length], ['Finalized', completed], ['Remaining', items.length - completed]].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-4"><dt className="text-neutral-300">{label}</dt><dd>{value}</dd></div>
              ))}
            </dl>
            <a className={primary} href="/evaluator">View assignments</a>
          </section>
        ) : (
          <>
            <div className="flex flex-wrap justify-between items-end gap-3 pb-6 border-b border-white/15">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Assigned teams</h1>
              {!!items.length && <p className="text-sm text-neutral-300"><strong className="text-white">{completed} of {items.length}</strong> evaluations finalized</p>}
            </div>
            <Assignments items={items} period={profile.period} />
          </>
        )}
      </DashboardLayout>
    </div>
  );
}
