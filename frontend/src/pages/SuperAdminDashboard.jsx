import AccountEditor from '../components/admin/AccountEditor';
import EvaluationCriteria from '../components/admin/EvaluationCriteria';
import { inputIST, periodMessage, showIST } from '../lib/evaluationPeriod';
import React, { useEffect, useRef, useState } from 'react';
import { AccountInput, AccountSelect } from '../components/common/AccountControls';
import TaskDialog from '../components/admin/TaskDialog';
import { usePage, Loading } from '../components/admin/ReviewList';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import MemberManagement from '../components/admin/MemberManagement';
import EvaluatorAssignmentManagement from '../components/admin/EvaluatorAssignmentManagement';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getApiBaseUrl } from '../lib/api';
import './TeamDashboard.css';
import './AdminDashboard.css';

const views = {
  selection: ['Final selection', 'teams'],
  teams: ['All teams', 'teams'],
  members: ['Members'],
  evaluators: ['Evaluators', 'teams'],
  submissions: ['Submissions', 'submission-config'],
  periods: ['Evaluation periods', 'evaluation-periods'],
  criteria: ['Evaluation criteria', 'evaluation-criteria'],
  exports: ['Export results'],
  accounts: ['Manage accounts'],
  staff: ['Staff accounts', 'users'],
  history: ['Selection history', 'audit-logs'],
  system: ['System history', 'system-audit-logs'],
};
const href = key => '/superadmin?view=' + key;
const links = Object.entries(views).map(([key, [label]]) => [href(key), label]);
const primary = 'admin-primary portal-primary';
const roles = { ADMIN: 'Admin', SUPER_ADMIN: 'Super admin', EVALUATOR_L1: 'Virtual round evaluator', EVALUATOR_L2: 'Final round evaluator', USER: 'User' };
const date = text => text && new Date(text).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const matches = (query, ...values) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase());

async function request(path, method = 'GET', body, signal) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');
  const headers = { Authorization: 'Bearer ' + session.access_token };
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }
  const response = await fetch(getApiBaseUrl() + path, { method, headers, body, signal });
  if (response.ok && response.headers.get('content-type')?.includes('spreadsheetml.sheet')) return response.blob();
  const json = await response.json();
  if (!response.ok || !json.success) throw new Error(json.message || 'Request failed. Please try again.');
  return json.data;
}

function useResource(path) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const { signal } = controller;
    setState({ loading: true });
    request(path, 'GET', undefined, signal).then(data => {
      if (!data) throw new Error();
      if (!signal.aborted) setState({ data });
    }).catch(() => {
      if (!signal.aborted) setState({ error: true });
    });
    return () => controller.abort();
  }, [path, version]);
  return { ...state, retry: () => setVersion(v => v + 1) };
}

function Failure({ retry }) {
  return <p role="alert" className="text-red-400 py-4">We couldn’t load this information. <button className="admin-link" onClick={retry}>Try again</button></p>;
}

function External({ url, children }) {
  return /^https?:\/\//i.test(url) && <a className="admin-link" href={url} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function TeamInfo({ team, shortlist, open }) {
  const { data, loading, error, retry } = useResource('/admin/teams/' + team.id);
  const [copy, setCopy] = useState('');
  async function copyCode() {
    try { await navigator.clipboard.writeText(team.code); setCopy('Code copied'); }
    catch { setCopy('Copy unavailable. Select the code above.'); }
  }
  if (loading) return <Loading>Loading team…</Loading>;
  if (error || !data?.team) return <Failure retry={retry} />;
  const { members, submission, finalSubmission } = data.team;
  const rounds = [['Virtual round', submission]];
  if (team.finalSelected || finalSubmission) rounds.push(['Final round', finalSubmission]);
  const state = decision(team, shortlist && team.adminSelected);
  return <div className="admin-list max-w-3xl">
    <div className="flex flex-wrap items-center gap-x-5">
      <span>{team.code}</span>
      <button className="admin-link" onClick={copyCode}>Copy code</button>
      <span role="status">{copy}</span>
      <span className={state.startsWith('Pending') ? 'text-amber-300' : team.superAdminRejected ? 'text-red-400' : 'text-white'}>{state}</span>
    </div>
    {team.superAdminRejected && <p className="text-red-400">{[team.rejectedByAdmin?.email, date(team.rejectedAt), team.rejectionReason].filter(Boolean).join(' · ')}</p>}
    <section className="py-6 my-3 border-y border-white/15">
      {rounds.map(([name, work]) => (
        <div key={name} className="mb-3">
          <h2 className="font-semibold text-white text-xl">{name} · {work?.problemStatementId || 'No submission'}</h2>
          {work && <>
            {work.submittedAt && <p>Submitted {date(work.submittedAt)}</p>}
            <div className="flex flex-wrap gap-x-6 mt-2">
              <External url={work.githubUrl}>View repository</External>
              <External url={work.driveUrl}>Watch demo</External>
            </div>
          </>}
        </div>
      ))}
      {team.selectedByAdmin && <p className="mt-3">Shortlisted by {team.selectedByAdmin.email}</p>}
    </section>
    {shortlist && team.adminSelected && <div className="flex flex-wrap gap-x-6 mt-6 mb-7">
      <button className={team.finalSelected ? 'admin-link' : primary} onClick={() => open(team.finalSelected ? 'undo' : 'final', team)}>
        {team.finalSelected ? 'Remove from final round' : 'Select for final round'}
      </button>
      {!team.superAdminRejected && <button className="admin-danger" onClick={() => open('reject', team)}>Reject team</button>}
    </div>}
    <details className="border-y border-white/15 py-1">
      <summary>Team members ({team.membersCount})</summary>
      <p className="mb-2">Team created {date(team.createdAt)}</p>
      <ul className="divide-y divide-white/10">
        {members?.map(({ id, role, registration: r }) => r && <li key={id || r.id}>
          <details className="admin-record" name="participant">
            <summary>
              <span className="text-white">{r.name} · {role === 'LEADER' ? 'Leader' : 'Member'}</span>
              <span className={r.verificationStatus === 'PENDING' ? 'text-amber-300' : r.verificationStatus === 'REJECTED' ? 'text-red-400' : ''}>{r.verificationStatus}</span>
            </summary>
            <p>{[r.email, r.mobileNumber].filter(Boolean).join(' · ')}</p>
            <p className="pb-4">{[r.enrollmentNumber, r.college, r.branch].filter(Boolean).join(' · ')}</p>
          </details>
        </li>)}
      </ul>
    </details>
  </div>;
}

function decision(team, shortlist) {
  if (team.finalSelected) return 'Final round';
  if (team.superAdminRejected) return 'Rejected';
  if (shortlist) return 'Pending decision';
  return team.adminSelected ? 'Shortlisted' : 'Pending review';
}

function Teams({ teams, shortlist }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const rows = teams.filter(t => !shortlist || t.adminSelected);
  const pending = t => decision(t, shortlist).startsWith('Pending');
  const results = rows.filter(t => (!filter || decision(t, shortlist) === filter) &&
    matches(query, t.name, t.code, t.leader?.name, t.selectedByAdmin?.email))
    .sort((a, b) => Number(pending(b)) - Number(pending(a)));
  const [items, pager] = usePage(results, [filter, query]);
  return <section className="admin-list">
    <div className="flex flex-wrap gap-x-6 gap-y-1 py-4">
      <span className="text-amber-300">{rows.filter(pending).length} pending</span>
      <span>{rows.length} {shortlist ? 'shortlisted' : 'teams'}</span>
      <span>{rows.filter(t => t.finalSelected).length} in final round</span>
    </div>
    {rows.length > 0 && <div className="grid sm:grid-cols-[1fr_14rem] gap-3 pb-5">
      <AccountInput id="search" label="Find team, code, leader or admin" required={false} type="search" value={query} onChange={e => setQuery(e.target.value)} />
      <AccountSelect id="filter" label="Status" value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">All statuses</option>
        {[...new Set(rows.map(t => decision(t, shortlist)))].map(value => <option key={value}>{value}</option>)}
      </AccountSelect>
    </div>}
    {!items.length && <p role="status">{rows.length ? 'No matching teams.' : shortlist ? 'Teams will appear here when an admin shortlists them.' : 'No teams registered yet.'}</p>}
    <ul className="divide-y divide-white/10 border-y border-white/15">
      {items.map(t => <li key={t.id}>
        <a className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_12rem_6rem] gap-x-4 items-center py-4 group"
          href={href(shortlist ? 'selection' : 'teams') + '&team=' + encodeURIComponent(t.id)}>
          <span className="min-w-0"><strong className="block text-base text-white">{t.name}</strong>{t.code}</span>
          <span className={'col-start-1 sm:col-start-auto ' + (pending(t) ? 'text-amber-300' : t.superAdminRejected ? 'text-red-400' : '')}>{decision(t, shortlist)}</span>
          <span className="row-start-1 col-start-2 row-span-2 sm:row-auto sm:col-auto text-right text-accent-secondary font-semibold group-hover:underline">{shortlist ? 'Review' : 'View team'}</span>
        </a>
      </li>)}
    </ul>{pager}
  </section>;
}

function eventLabel(value) {
  const words = value.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

function EventDetails({ event }) {
  let metadata = event.metadata;
  if (typeof metadata === 'string') {
    try { metadata = JSON.parse(metadata); }
    catch { metadata = { note: metadata }; }
  }
  const fields = [
    ['Recorded by', event.adminUser?.email || event.actorEmail || event.adminUserId || event.actorId],
    ['Time', ['EVALUATION_CRITERIA', 'APP_USER'].includes(event.targetType) ? showIST(event.createdAt) : date(event.createdAt)],
    ['Team', event.team?.name], ['Team code', event.team?.code],
    ['Participant', event.registration?.name], ['Email', event.registration?.email],
    ['Target', event.targetName], ['Target email', event.targetEmail], ['Target ID', event.targetId],
    ['Reason', event.reason],
    ...Object.entries(metadata || {}).map(([key, value]) => [
      eventLabel(key), event.targetType === 'EVALUATION_PERIOD' && value ? showIST(value) : value
    ]),
  ];
  return <dl className="divide-y divide-white/10 max-w-3xl">
    {fields.map(([label, value], index) => value != null && value !== '' && (
      <div key={index} className="grid sm:grid-cols-[12rem_1fr] gap-1 py-4 text-sm">
        <dt className="text-neutral-400">{label}</dt>
        <dd className="min-w-0 break-words">{label === 'Fields' && Array.isArray(value) ? value.map(eventLabel).join(', ') : event.targetType === 'EVALUATION_CRITERIA' && Array.isArray(value) ? (
          <ol className="space-y-4">{value.map((item, i) => (
            <li key={item.key}>
              <strong className="text-white">{i + 1}. {item.label} · {item.maxScore} marks</strong>
              <p className="mt-1">{item.description}</p>
            </li>
          ))}</ol>
        ) : typeof value === 'object' ? JSON.stringify(value) : String(value)}</dd>
      </div>
    ))}
  </dl>;
}

function Directory({ data, view, self, open }) {
  const [query, setQuery] = useState('');
  const staff = view === 'staff';
  const rows = staff ? data.filter(u => ['ADMIN', 'SUPER_ADMIN'].includes(u.role)) : data;
  const [items, pager] = usePage(rows.filter(row => staff ? matches(query, row.email, roles[row.role]) : matches(query, JSON.stringify(row).replaceAll('_', ' '))), [query]);
  return <section className="admin-list">
    <div className="flex flex-wrap items-center gap-4 py-5">
      <div className="flex-1 min-w-[min(100%,18rem)]">
        <AccountInput id="lookup" type="search" required={false} label={staff ? 'Find admin by email or role' : 'Search recent events'} value={query} onChange={e => setQuery(e.target.value)} />
      </div>
      {staff && <button className={primary} onClick={() => open('admin')}>Create admin account</button>}
    </div>
    {!staff && rows.length > 0 && <p className="pb-3">Showing recent events, newest first. Open an event for details.</p>}
    {!items.length && <p role="status">{query ? 'No matches found.' : staff ? 'No administrators found.' : 'No events recorded.'}</p>}
    <ul className="divide-y divide-white/10 border-y border-white/15">
      {items.map(row => {
        const disabled = row.status === 'DISABLED';
        const protectedAccount = row.id === self || row.role === 'SUPER_ADMIN';
        const subject = row.team?.name || row.registration?.name || row.targetName || row.targetEmail || row.targetId;
        if (!staff) return <li key={row.id}>
          <a className="grid sm:grid-cols-[1fr_auto] gap-x-5 py-4 items-center group" href={href(view) + '&event=' + encodeURIComponent(row.id)}>
            <span><strong className="block text-white group-hover:text-accent-secondary text-base">{eventLabel(row.action)}</strong>{subject}</span>
            <time>{date(row.createdAt)}</time>
          </a>
        </li>;
        return <li key={row.id}>
          <details className="admin-record" name="entry">
            <summary>
              <span><strong className="block text-white text-base">{row.email}</strong>{roles[row.role]}</span>
              <span className={disabled ? 'text-red-400' : ''}>{disabled ? 'Disabled' : 'Active'}</span>
            </summary>
            {protectedAccount ? <p className="pb-4">{row.id === self ? 'Your account' : 'Protected super admin account'}</p> :
              <div className="flex flex-wrap gap-x-6 pb-3">
                <button className="admin-link" onClick={() => open('role', row)}>Change role</button>
                <button className="admin-link" onClick={() => open(disabled ? 'enable' : 'disable', row)}>{disabled ? 'Enable' : 'Disable'} account</button>
                <button className="admin-danger" onClick={() => open('delete', row)}>Delete account</button>
              </div>}
          </details>
        </li>;
      })}
    </ul>{pager}
  </section>;
}

function ExportResults() {
  const [round, setRound] = useState('ROUND_1');
  const [state, setState] = useState('');
  const pending = useRef(false);
  const name = round === 'ROUND_1' ? 'virtual' : 'final';
  const busy = state === 'loading';
  async function download() {
    if (pending.current) return;
    pending.current = true;
    setState('loading');
    try {
      const file = await request('/superadmin/exports/' + round, 'POST');
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'hackathon-' + name + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      setState('success');
    } catch {
      setState('error');
    } finally {
      pending.current = false;
    }
  }
  return <section className="admin-list max-w-xl py-6">
    <AccountSelect label="Round" id="export-round" value={round} disabled={busy}
      onChange={e => { setRound(e.target.value); setState(''); }}>
      <option value="ROUND_1">Virtual round</option>
      <option value="ROUND_2">Final round</option>
    </AccountSelect>
    <p className="mt-5 text-neutral-300">The workbook includes {name === 'virtual' ? 'all teams' : 'finalists and teams with final round records'}, even when a submission or review is missing.</p>
    <dl className="my-6 border-y border-white/15 divide-y divide-white/15">
      {[
        ['Submissions', 'Selected problem, GitHub and video links'],
        ['Evaluations', 'Marks, maximums, feedback and review status'],
        ['Results', 'Finalized scores, shortlist and final selection']
      ].map(([label, detail]) => <div key={label} className="py-4 sm:grid sm:grid-cols-[8rem_1fr]">
        <dt className="font-semibold">{label}</dt><dd className="mt-1 sm:mt-0 text-neutral-300">{detail}</dd>
      </div>)}
    </dl>
    <button className={primary} disabled={busy} onClick={download}>{busy ? 'Preparing workbook…' : 'Download Excel workbook'}</button>
    <p className="mt-3 text-sm text-neutral-400">All times are in IST. Each export is logged.</p>
    {busy && <Loading>Preparing the {name} round export…</Loading>}
    {state === 'success' && <p role="status" className="mt-4 text-accent-secondary">Download started for hackathon-{name}.xlsx</p>}
    {state === 'error' && <p role="alert" className="mt-4 text-red-400">Could not download the workbook. Check your connection and try again.</p>}
  </section>;
}

function Periods({ round, period, open }) {
  const label = round === 'ROUND_1' ? 'Virtual round' : 'Final round';
  return <section className="admin-list max-w-xl py-6">
    <AccountSelect label="Round" id="evaluation-round" value={round}
      onChange={e => window.location.assign(href('periods') + '&round=' + e.target.value)}>
      <option value="ROUND_1">Virtual round</option>
      <option value="ROUND_2">Final round</option>
    </AccountSelect>
    <p className={'my-6 font-medium ' + (period.status === 'OPEN' ? 'text-accent-secondary' : 'text-amber-300')}>
      {periodMessage(period)}
    </p>
    {period.startsAt && <dl className="divide-y divide-white/15 border-y border-white/15 mb-5">
      {[['Start', period.startsAt], ['End', period.endsAt]].map(([name, date]) =>
        <div key={name} className="flex flex-wrap justify-between gap-2 py-4">
          <dt>{name}</dt><dd className="text-white tabular-nums">{showIST(date)}</dd>
        </div>)}
    </dl>}
    <p className="leading-relaxed text-sm">Evaluators can save drafts and revise their own scores during this period. At the end time, all scores become read-only, including drafts.</p>
    {round === 'ROUND_1' && <p className="mt-3 text-sm">Selecting a finalist permanently locks that team’s virtual scores, even if the period reopens.</p>}
    <button className={primary + ' mt-6'} onClick={() => open('period', { ...period, round, label })}>
      {period.startsAt ? 'Edit period' : 'Set period'}
    </button>
  </section>;
}

function Submissions({ config, open }) {
  const { round, problemStatements: files, submissionOpen: active } = config;
  return <section className="admin-list divide-y divide-white/15">
    <div className="max-w-sm py-5">
      <AccountSelect label="Round" id="submission-round" value={round}
        onChange={event => window.location.assign(href('submissions') + '&round=' + event.target.value)}>
        <option value="ROUND_1">Virtual round</option>
        <option value="ROUND_2">Final round</option>
      </AccountSelect>
    </div>
    <div className="py-5 flex flex-wrap gap-4 items-center justify-between">
      <div>
        <h2 className={'text-xl font-semibold ' + (active ? 'text-white' : 'text-amber-300')}>{active ? 'Submissions open' : 'Submissions closed'}</h2>
        {active && config.submissionOpenedAt && <p>Opened {date(config.submissionOpenedAt)}</p>}
      </div>
      {(active || files.length > 0) && <button className={active ? 'admin-danger' : primary} onClick={() => open(active ? 'close' : 'open', config)}>
        {active ? 'Close submissions' : 'Open submissions'}
      </button>}
    </div>
    <div className="py-5">
      <h2 className="text-xl font-semibold text-white">Problem statements</h2>
      <p className="mt-1">Publish one to three PDFs, up to 15 MB each. Teams choose one.</p>
      {!files.length && <p className="mt-4 text-amber-300">Upload a PDF to open submissions.</p>}
      {files.map(file => (
        <div key={file.id} className="flex flex-wrap justify-between items-center py-4 border-b border-white/15 gap-x-5">
          <div className="min-w-0 break-words">
            <h3 className="text-white font-medium">{file.title} · {file.pdfName}</h3>
            {file.selected > 0 && <p className="mt-1 text-sm">Locked · Selected by {file.selected} {file.selected === 1 ? 'team' : 'teams'}</p>}
          </div>
          <div className="flex flex-wrap gap-x-5">
            <External url={file.pdfUrl}>View PDF</External>
            {!file.selected && <>
              <button className="admin-link" onClick={() => open('replace', { ...file, round })}>Replace</button>
              {(!active || files.length > 1) && <button className="admin-danger" onClick={() => open('remove', { ...file, round })}>Remove</button>}
            </>}
          </div>
        </div>
      ))}
      {files.length < 3 && <button className={primary + ' mt-5'} onClick={() => open('upload', config)}>Upload PDF</button>}
    </div>
  </section>;
}

function Action({ action, close, saved }) {
  const { kind, target: t } = action;
  const [review, setReview] = useState(null);
  const [times, setTimes] = useState({ startsAt: inputIST(t.startsAt), endsAt: inputIST(t.endsAt) });
  const [role, setRole] = useState(t.role);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const team = 'teams/' + t.id;
  const user = 'users/' + t.id;
  const config = 'submission-config/';
  const roundName = t.round === 'ROUND_2' ? 'final round' : 'virtual round';
  const pdf = kind === 'replace' || kind === 'upload';
  const [title, description, path, method = 'POST', payload] = {
    period: ['Review period', t.label + ' · Enter both times in Indian Standard Time (IST).', 'evaluation-periods/' + t.round, 'PUT'],
    final: ['Select for final round', 'The team will join the final round. Its virtual scores will lock permanently, even if selection is undone. Any previous rejection will be cleared.', team + '/final-select', 'POST', { selected: true }],
    undo: ['Remove from final round', 'The team will lose its finalist status and stay on the shortlist.', team + '/final-select', 'POST', { selected: false }],
    reject: ['Reject team', 'This removes the team from the shortlist and the final round.', team + '/reject'],
    open: ['Open submissions', 'Teams can submit or update their work for the ' + roundName + '.', config + 'open'],
    close: ['Close submissions', 'Teams can no longer submit or edit work for the ' + roundName + '. Existing submissions will be kept.', config + 'close'],
    replace: ['Replace PDF', 'The new file will replace ' + t.pdfName + ' in the ' + roundName + '. Check the file before confirming.', config + 'pdf'],
    remove: ['Remove PDF', t.pdfName + ' will no longer be available in the ' + roundName + '.', config + 'pdf/' + t.id + '?round=' + t.round, 'DELETE'],
    upload: ['Upload PDF', 'Add a problem statement to the ' + roundName + '.', config + 'pdf'],
    admin: ['Create admin account', 'This account will have administrator access.', 'admins'],
    role: ['Change role', t.email + ' will lose admin access and leave this list if you change their role.', user + '/role', 'PATCH', { role }],
    enable: ['Enable account', t.email + ' will regain access.', user + '/status', 'PATCH', { status: 'ACTIVE' }],
    disable: ['Disable account', t.email + ' will lose access. You can enable this account again.', user + '/status', 'PATCH', { status: 'DISABLED' }],
    delete: ['Delete account', 'Permanently delete ' + t.email + ', including sign-in access, registration, uploaded files and team memberships. This cannot be undone.', user, 'DELETE'],
  }[kind];

  async function submit(event) {
    event.preventDefault();
    if (lock.current) return;
    const values = new FormData(event.currentTarget);
    let body = ['open', 'close'].includes(kind) ? { round: t.round } : payload;
    if (kind === 'period') {
      body = times;
      if (body.endsAt <= body.startsAt) return setError('End time must be after start time.');
      if (!review) {
        setError('');
        setReview(body);
        return;
      }
      body = review;
    }
    if (pdf) {
      const file = values.get('pdf');
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return setError('Choose a PDF file.');
      if (file.size > 15 * 1024 * 1024) return setError('Choose a PDF up to 15 MB.');
      values.set('round', t.round);
      if (kind === 'replace') values.set('replaceId', t.id);
      body = values;
    }
    if (kind === 'reject') body = { reason: values.get('reason').trim() };
    if (kind === 'admin') body = { email: values.get('email').trim(), password: values.get('password') };
    if (kind === 'delete') {
      const confirmEmail = values.get('email').trim().toLowerCase();
      if (confirmEmail !== t.email.trim().toLowerCase()) return setError('Enter the exact email address shown above.');
      body = { confirmEmail, reason: values.get('reason') || undefined };
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await request('/superadmin/' + path, method, body);
      saved({
        period: t.label + ' evaluation period saved.',
        final: t.name + ' selected for the final round.',
        undo: t.name + ' returned to the shortlist.',
        reject: t.name + ' rejected and removed from the shortlist.',
        admin: 'Admin account created for ' + body?.email + '.',
        role: 'Role updated for ' + t.email + '.',
        enable: t.email + ' enabled.', disable: t.email + ' disabled.', delete: t.email + ' deleted.',
        open: 'Submissions opened.', close: 'Submissions closed.',
        remove: 'Problem statement removed.', replace: 'Problem statement replaced.', upload: 'Problem statement uploaded.',
      }[kind]);
    } catch (err) {
      setError(err instanceof TypeError || err instanceof SyntaxError ? 'We couldn’t confirm the change. Check the latest status before retrying.' : err.message);
      setBusy(false);
      lock.current = false;
    }
  }

  const heading = {
    period: 'Evaluation period',
    final: 'Advance ' + t.name + '?', undo: 'Return ' + t.name + ' to review?',
    reject: 'Reject ' + t.name + '?', replace: 'Replace the problem statement?',
    remove: 'Remove this problem statement?', upload: 'Upload the problem statement', admin: 'New administrator',
    open: 'Start accepting submissions?', close: 'Stop accepting submissions?',
    role: 'Change admin access', enable: 'Restore access?', disable: 'Suspend access?',
    delete: 'Delete this account permanently?',
  }[kind];
  if (review) return (
    <TaskDialog key="confirm-period" title={'Save the ' + roundName + ' period?'}
      description="This replaces the current schedule immediately. A period that includes the current time allows revisions. An end time in the past closes scoring. Selection locks stay in place."
      confirm="Save period" submit={submit} busy={busy} error={error}
      dismiss={() => { setError(''); setReview(null); }}>
      <p>Start · {showIST(review.startsAt + ':00+05:30')}</p>
      <p>End · {showIST(review.endsAt + ':00+05:30')}</p>
    </TaskDialog>
  );
  return (
    <TaskDialog title={heading} description={description}
      confirm={kind === 'undo' ? 'Remove finalist' : kind === 'final' ? 'Confirm selection' : title}
      danger={['delete','reject','disable','undo','close','remove','replace'].includes(kind)}
      disabled={kind === 'role' && role === t.role} error={error} busy={busy} submit={submit} dismiss={close}>
      {kind === 'period' && ['startsAt', 'endsAt'].map(name =>
        <AccountInput type="datetime-local" style={{ colorScheme: 'dark' }} key={name} id={name} name={name}
          label={name === 'startsAt' ? 'Start (IST)' : 'End (IST)'}
          value={times[name]} onChange={e => setTimes({ ...times, [name]: e.target.value })} />)}
      {kind === 'role' && <AccountSelect label="New role" id="role" value={role} onChange={e => setRole(e.target.value)}>
        {Object.keys(roles).filter(k => k !== 'SUPER_ADMIN').map(k => <option value={k} key={k}>{roles[k]}</option>)}
      </AccountSelect>}
      {pdf && <AccountInput type="file" name="pdf" id="pdf" label="Problem statement (PDF, up to 15 MB)" accept="application/pdf,.pdf" />}
      {['admin', 'delete'].includes(kind) && <AccountInput type={kind === 'admin' ? 'email' : 'text'} name="email" id="email" autoComplete="off" label={kind === 'admin' ? 'Email address' : 'Confirm email address'} />}
      {kind === 'admin' && <><AccountInput name="password" id="password" label="Initial password" autoComplete="new-password" visible={visible} onToggle={() => setVisible(!visible)} minLength={8} aria-describedby="rules" />
        <p id="rules" className="text-sm text-neutral-300">Use at least 8 characters.</p></>}
      {['delete', 'reject'].includes(kind) && <AccountInput name="reason" id="reason" multiline required={false} label="Reason (optional)" />}
    </TaskDialog>
  );
}

export default function SuperAdminDashboard() {
  const { appUser, user, signOut } = useAuth();
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('view');
  const view = Object.hasOwn(views, requested) ? requested : 'selection';
  const [title, endpoint] = views[view];
  const round = params.get('round') === 'ROUND_2' ? 'ROUND_2' : 'ROUND_1';
  const query = ['periods', 'criteria'].includes(view) ? '/' + round : view === 'submissions' && params.get('round') === 'ROUND_2' ? '?round=ROUND_2' : '';
  const { data, loading, error, retry: loadAllData } = useResource(endpoint && '/superadmin/' + endpoint + query);
  const teams = endpoint === 'teams' ? data || [] : [];
  const reviewId = ['selection', 'teams'].includes(view) && params.get('team');
  const currentTeam = reviewId && teams.find(team => String(team.id) === reviewId);
  const eventId = ['history', 'system'].includes(view) && params.get('event');
  const event = eventId && data?.find(row => String(row.id) === eventId);
  const [action, setAction] = useState(null);
  const [message, setMessage] = useState('');
  const [exiting, setExiting] = useState(false);
  function open(kind, target = {}) {
    setMessage('');
    setAction({ kind, target });
  }
  async function logout() {
    setExiting(true);
    try { await signOut(); }
    catch { setMessage('Could not sign out. Please try again.'); setExiting(false); }
  }
  return (
    <div className="admin-workspace keyboard-focus-zone relative flex flex-col min-h-[calc(100svh-65px)] bg-bg-base text-white">
      <GlobalPageBackground />
      <header className="relative z-10 bg-bg-base/90 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex items-center justify-between gap-4">
          <BrandLogo className="min-h-11" />
          <div className="flex items-center gap-5">
            <span className="hidden sm:block text-sm text-neutral-300 break-all">{appUser?.email || user?.email}</span>
            <button className="min-h-11 text-sm hover:underline cursor-pointer" disabled={exiting} onClick={logout}>Sign out</button>
          </div>
        </div>
      </header>
      <DashboardLayout compact current={href(view)} links={links}>
        <section aria-label={title}>
          {(reviewId || eventId) && <a className="admin-link mb-2" href={href(view)}>Back to {title.toLowerCase()}</a>}
          <div className="flex items-center justify-between gap-4 border-b border-white/15 pb-6">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{reviewId ? currentTeam?.name || 'Team review' : eventId ? event ? eventLabel(event.action) : 'Event details' : title}</h1>
            {endpoint && !['evaluators', 'criteria'].includes(view) && <button className="min-h-11 shrink-0 text-sm text-neutral-300 hover:underline cursor-pointer" disabled={loading} onClick={() => { setMessage(''); loadAllData(); }}>Refresh</button>}
          </div>
          {message && <p role="status" className="text-accent-secondary mt-4">{message}</p>}
          {view === 'exports' ? <ExportResults /> :
            view === 'accounts' ? <AccountEditor request={request} /> :
            view === 'members' ? <MemberManagement dashboard paged /> :
            loading ? <Loading>Loading {title.toLowerCase()}…</Loading> :
            error ? <Failure retry={loadAllData} /> :
            eventId ? event ? <EventDetails event={event} /> : <p role="alert" className="text-red-400 py-5">This event is no longer in recent history.</p> :
            reviewId ? currentTeam ? <TeamInfo team={currentTeam} shortlist={view === 'selection'} open={open} /> :
              <p role="alert" className="text-red-400 py-5">This team is no longer available.</p> :
            view === 'evaluators' ? <EvaluatorAssignmentManagement dashboard paged teams={teams} onRefreshTeams={loadAllData} /> :
            view === 'criteria' ? <EvaluationCriteria config={data} request={request}
              saved={() => { setMessage('Evaluation criteria saved.'); loadAllData(); }} /> :
            view === 'periods' ? <Periods round={round} period={data} open={open} /> :
            view === 'submissions' ? <Submissions config={data} open={open} /> :
            endpoint === 'teams' ? <Teams teams={teams} shortlist={view === 'selection'} /> :
            <Directory data={data} view={view} self={appUser?.id} open={open} />}
        </section>
        {action && <Action action={action} close={() => setAction(null)} saved={text => { setAction(null); setMessage(text); loadAllData(); }} />}
      </DashboardLayout>
    </div>
  );
}
