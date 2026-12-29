import { parseVideoLink } from '../lib/videoLink';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { EventFooter } from '../components/layout/EventFooter';
import React, { useEffect, useRef, useState } from 'react';
import { GlobalPageBackground, BrandLogo } from '../components/common';
import { AccountInput, AccountSelect, FieldError } from '../components/common/AccountControls';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getApiBaseUrl } from '../lib/api';
import './TeamDashboard.css';

const primary = 'inline-flex justify-center items-center min-h-11 px-5 rounded-xl portal-primary text-white text-sm font-semibold cursor-pointer disabled:cursor-wait';
const link = 'inline-flex items-center justify-center min-h-11 min-w-11 text-sm text-accent-secondary hover:underline cursor-pointer disabled:text-neutral-400';
const secondary = 'inline-flex items-center justify-center min-h-11 min-w-11 text-sm text-neutral-300 hover:text-white hover:underline cursor-pointer disabled:cursor-wait';
const round = new URLSearchParams(window.location.search).get('round') === 'ROUND_2' ? 'ROUND_2' : 'ROUND_1';
const verification = { VERIFIED: 'Verified', PENDING: 'Pending', REJECTED: 'Rejected' };

function navigateTo(path) {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function dateText(value) {
  if (!value || Number.isNaN(Date.parse(value))) return null;
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function webLink(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? value : null;
  } catch {
    return null;
  }
}

async function sessionToken() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in again to access your team.');
  return session.access_token;
}

async function request(path, token, { body, signal } = {}) {
  const res = await fetch(getApiBaseUrl() + path, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000),
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body && { 'Content-Type': 'application/json' })
    },
    body: body && JSON.stringify(body)
  });
  const json = await res.json().catch(() => null);
  if (path === '/teams/my-team' && res.status === 404 && /not currently a member/i.test(json?.message)) return null;
  if (res.status === 401) throw new Error('Please sign in again to access your team.');
  if (!res.ok || !json?.success) {
    const message = res.status < 500 && typeof json?.message === 'string' ? json.message : '';
    throw new Error(message || 'The service is unavailable. Please try again.');
  }
  return json.data;
}

function errorText(error) {
  if (error instanceof TypeError || error.name === 'TimeoutError') {
    return 'We couldn’t complete the request. Please try again. If this continues, contact the organizers.';
  }
  return error.message;
}

function Retry({ message, reload }) {
  return (
    <div>
      <p role="alert" className="mb-3 text-neutral-200">{message}</p>
      <button className={primary} onClick={reload}>Try again</button>
    </div>
  );
}

function TeamSetup({ save, busy, reload }) {
  const [joining, setJoining] = useState(() => new URLSearchParams(window.location.search).get('action') === 'join');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    const field = event.currentTarget.elements[0];
    const value = joining ? code.trim().toUpperCase() : name.trim();
    let message = '';
    if (joining) {
      if (!value) message = 'Team code is required.';
      else if (!/^GCX-[A-Za-z0-9]{6}$/i.test(value)) message = 'Enter GCX- followed by six letters or numbers.';
    } else {
      if (!value) message = 'Team name is required.';
      else if (value.length < 2) message = 'Team name must be at least 2 characters.';
    }
    setError(message);
    if (message) {
      field.focus();
      return;
    }
    try {
      if (joining) await save('/teams/join', { teamCode: value }, 'You joined the team.');
      else await save('/teams', { name: value }, 'Team created. You’re the team leader.');
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <section className="max-w-lg mx-auto py-4 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">No team yet</h1>
        <button className={secondary} disabled={busy} onClick={reload}>Refresh</button>
      </div>
      <p className="mt-3 text-neutral-300">
        {joining ? 'Enter the code from your team leader.' : 'Create a team to get a code you can share with up to five teammates.'}
      </p>
      <form className="mt-6 space-y-4" onSubmit={submit} noValidate>
        <div className="space-y-2">
          <AccountInput
            type="text"
            id={joining ? 'team-code' : 'team-name'}
            label={joining ? 'Team code' : 'Team name'}
            value={joining ? code : name}
            maxLength={joining ? 10 : 50}
            readOnly={busy}
            onChange={e => {
              if (joining) setCode(e.target.value.toUpperCase());
              else setName(e.target.value);
              setError('');
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'team-error' : 'team-hint'}
          />
          {error ? <FieldError id="team-error">{error}</FieldError> : (
            <p id="team-hint" className="text-sm text-neutral-300">
              {joining ? 'GCX- followed by six letters or numbers.' : 'Use 2 to 50 characters.'}
            </p>
          )}
        </div>
        <button type="submit" disabled={busy} className={primary + ' w-full'}>
          {busy ? (joining ? 'Joining…' : 'Creating…') : (joining ? 'Join team' : 'Create team')}
        </button>
      </form>
      <button className={link + ' mt-2'} disabled={busy} onClick={() => { setJoining(!joining); setError(''); }}>
        {joining ? 'Create a team instead' : 'Have a code? Join a team'}
      </button>
    </section>
  );
}

function TeamLoading() {
  return (
    <div role="status" className="py-4">
      <p className="text-sm text-neutral-200">Loading your team and submission…</p>
      <div aria-hidden="true">
        <div className="team-loading-track mt-4 h-0.5 overflow-hidden bg-white/10">
          <div className="w-1/3 h-full bg-accent-secondary" />
        </div>
        <div className="grid gap-8 md:grid-cols-2 md:gap-16 mt-10 motion-safe:animate-pulse">
          <div className="space-y-5">
            <div className="h-7 w-1/2 rounded bg-white/10" />
            <div className="h-4 w-3/4 rounded bg-white/10" />
            <div className="h-12 rounded-xl bg-white/5" />
          </div>
          <div className="space-y-5">
            <div className="h-6 w-1/3 rounded bg-white/10" />
            <div className="h-4 w-2/3 rounded bg-white/10" />
            <div className="h-4 w-1/2 rounded bg-white/5" />
          </div>
        </div>
      </div>
    </div>
  );
}

// The current API returns one PDF. A published list, when provided, owns both
// the download links and the IDs available in the selector.
function problemFiles(phase) {
  if (!Array.isArray(phase.problemStatements)) return [];
  return phase.problemStatements.filter(item => typeof item?.id === 'string' && item.id.trim());
}

function ProblemDownload({ pdfUrl, pdfName, label = 'problem statements' }) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);
  const url = webLink(pdfUrl);

  async function download() {
    if (downloading) return;
    setDownloading(true);
    setFailed(false);
    try {
      // The storage URL is signed and cross-origin. Request the file only on demand.
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error();
      const file = await response.blob();
      if (!(await file.slice(0, 5).text()).startsWith('%PDF-')) throw new Error();
      const objectUrl = URL.createObjectURL(file);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = pdfName || (label === 'problem statements' ? 'problem-statements.pdf' : label + '.pdf');
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  }

  if (!url) return (
    <p role="status" className="mt-3 text-sm text-neutral-200">
      We couldn’t load {label}. Please let the organizers know if the file stays unavailable.
    </p>
  );

  return (
    <div>
      <button type="button" className={link + ' text-left underline break-all'} disabled={downloading} onClick={download}>
        {downloading ? 'Downloading…' : 'Download ' + label}
      </button>
      {failed && (
        <p role="alert" className="text-sm">
          We couldn’t download the file.{' '}
          <a className={link} href={url} target="_blank" rel="noopener noreferrer">Open the PDF in a new tab</a>
        </p>
      )}
    </div>
  );
}

function ProjectForm({ submission, busy, save, close, markDraft, files }) {
  const dirty = useRef(false);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { problemStatementId, githubUrl, driveUrl } = Object.fromEntries(new FormData(form));
    const invalid = {};
    if (!problemStatementId) invalid.problemStatementId = 'Select a problem statement.';
    if (!githubUrl.startsWith('https://')) invalid.githubUrl = 'Enter an HTTPS GitHub repository URL.';
    if (!parseVideoLink(driveUrl)) invalid.driveUrl = 'Enter a valid HTTPS demo video link.';
    setErrors(invalid);
    setMessage('');
    const first = Object.keys(invalid)[0];
    if (first) {
      form.elements.namedItem(first).focus();
      return;
    }
    try {
      await save('/teams/submission', {
        round, problemStatementId, githubUrl: githubUrl.trim(), driveUrl: driveUrl.trim()
      }, 'Team submission saved.', Boolean(submission));
    } catch (err) {
      setMessage(errorText(err) + ' Your entries are still here.');
    }
  }

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={submit}
      onChange={event => {
        dirty.current = true;
        markDraft(true);
        const name = event.target.name;
        setErrors(prev => ({ ...prev, [name]: undefined }));
        setMessage('');
      }}
    >
      <div className="space-y-2">
        <AccountSelect label="1. Choose a problem statement"
          autoFocus={Boolean(submission)}
          id="problem"
          aria-required="true"
          name="problemStatementId"
          defaultValue={submission?.problemId || ''}
          disabled={busy}
          aria-invalid={Boolean(errors.problemStatementId)}
          aria-describedby={errors.problemStatementId ? 'problem-error' : undefined}
        >
          <option value="">Select a problem</option>
          {files.map(file => (
            <option key={file.id} value={file.id}>{file.title} · {file.pdfName}</option>
          ))}
        </AccountSelect>
        {errors.problemStatementId && <FieldError id="problem-error">{errors.problemStatementId}</FieldError>}
      </div>
      {['githubUrl', 'driveUrl'].map(name => (
        <div key={name} className="space-y-2">
          <AccountInput
            type={name === 'driveUrl' ? 'text' : 'url'}
            inputMode="url"
            required={false}
            aria-required="true"
            id={name}
            name={name}
            readOnly={busy}
            label={name === 'githubUrl' ? '2. GitHub repository link' : '3. Demo video link'}
            defaultValue={submission?.[name] || ''}
            aria-invalid={Boolean(errors[name])}
            aria-describedby={name + '-hint' + (errors[name] ? ' ' + name + '-error' : '')}
          />
          {errors[name] && <FieldError id={name + '-error'}>{errors[name]}</FieldError>}
          <p id={name + '-hint'} className="text-sm leading-relaxed text-neutral-300">
            {name === 'githubUrl' ? 'Link to the project repository. Make sure the evaluators can open it.' : (
              <>
                <span className="block mb-2">
                  Record a walkthrough of your website with voice narration. Explain what it does as you show its main features.
                  The portal only takes a link, so your video host sets the length and file size limits.
                </span>
                Use any HTTPS video link. Check it in a private window to make sure evaluators can watch without signing in or requesting access.
                <span className="block mt-2">
                  On YouTube, choose Public or Unlisted. On Google Drive, set “Anyone with the link” to Viewer.
                </span>
              </>
            )}
          </p>
        </div>
      ))}
      {message && <p role="alert" className="text-sm text-neutral-200">{message}</p>}
      <div className="flex flex-wrap gap-x-5">
        <button type="submit" className={primary + ' relative overflow-hidden'} disabled={busy} aria-busy={busy}>
          {busy ? (
            <span role="status">Saving…
              <span aria-hidden="true" className="team-loading-track absolute inset-x-0 bottom-0 h-0.5">
                <span className="block w-1/3 h-full bg-accent-secondary" />
              </span>
            </span>
          ) : submission ? 'Update submission' : 'Submit'}
        </button>
        {submission && <button
          type="button"
          className={secondary}
          disabled={busy}
          onClick={() => {
            if (!dirty.current || window.confirm('Discard your unsaved project changes?')) close();
          }}
        >
          Cancel
        </button>}
      </div>
    </form>
  );
}

function Submission({ drafting, phase, error, reload, isLeader, busy, save, editing, setEditing, markDraft, success }) {
  const project = phase?.submission;
  const files = phase && problemFiles(phase);
  const open = phase?.submissionOpen;
  const updated = dateText(project?.updatedAt || project?.submittedAt);
  const canSubmit = isLeader && open && files?.length !== 0;
  const showForm = canSubmit && (!project || editing);

  return (
    <section aria-labelledby="round">
      {(phase?.finalSelected || round === 'ROUND_2') && (
        <nav aria-label="Submission round" className="flex gap-6 mb-3 text-sm">
          {['ROUND_1', 'ROUND_2'].map(id => (
            <button key={id} type="button" disabled={busy || round === id}
              aria-current={round === id ? 'page' : undefined}
              className={round === id ? 'min-h-11 border-b-2 border-accent-secondary font-semibold' : link}
              onClick={() => {
                if (!drafting || window.confirm('Discard unsaved changes and switch rounds?')) {
                  window.location.assign('/team?round=' + id + '#round');
                }
              }}>{id === 'ROUND_1' ? 'Virtual' : 'Final'}</button>
          ))}
        </nav>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 id="round" tabIndex={-1} className="scroll-mt-6 text-xl font-semibold tracking-tight">{round === 'ROUND_2' ? 'Final round' : 'Virtual round'}</h2>
        {canSubmit && project && !editing && (
          <button type="button" className={link} onClick={() => setEditing(true)}>Edit</button>
        )}
      </div>
      {error ? (
        <div className="mt-3"><Retry message={error} reload={reload} /></div>
      ) : (
        <>
          <p className="mt-2 text-sm text-accent-secondary">
            {project ? 'Submitted' : 'Not submitted'} · {open ? 'Round open' : 'Round closed'}
          </p>
          {open && !project && (
            <p className="mt-3 text-sm leading-relaxed text-neutral-200">
              {isLeader ? 'Submit one project for your team.' : 'Your team leader submits the problem ID, GitHub repository and a link to a narrated walkthrough of your website.'}
            </p>
          )}
          {open && (
            files.length ? files.map(file => (
              <ProblemDownload
                key={file.id}
                label={file.title + ' · ' + file.pdfName.replace(/\.pdf$/i, '')}
                pdfUrl={file.pdfUrl}
                pdfName={file.pdfName}
              />
            )) : <p role="status">The organizers haven’t published any problems yet.</p>
          )}
          {showForm ? (
            <ProjectForm
              submission={project}
              files={files}
              busy={busy}
              save={save}
              markDraft={markDraft}
              close={() => { markDraft(false); setEditing(false); }}
            />
          ) : project && (
            <div className="mt-4">
              {success && <p role="status" className="mb-3 text-accent-secondary">{success}</p>}
              <p>Problem statement · {[project.problemStatementId, files.find(file => file.id === project.problemId)?.pdfName].filter(Boolean).join(' · ')}</p>
              {open && (
                <dl className="mt-4 text-sm space-y-3">
                  {[
                    ['GitHub repository', project.githubUrl],
                    ['Demo video', project.driveUrl]
                  ].map(([label, url]) => webLink(url) && (
                    <div key={label}>
                      <dt className="text-neutral-300">{label}</dt>
                      <dd><a className={link + ' underline break-all max-w-full'} target="_blank" rel="noopener noreferrer" href={url}>{url}</a></dd>
                    </div>
                  ))}
                </dl>
              )}
              {updated && <p className="mt-3 text-sm text-neutral-300">Last saved {updated}</p>}
              {isLeader && (
                <button type="button" disabled className="mt-5 min-h-11 rounded-xl border border-white/10 bg-surface-1 px-5 text-sm font-medium text-neutral-300">
                  Submitted
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

const statusColor = { PENDING: 'text-amber-300', REJECTED: 'text-red-400' };

function TeamVerification({ members, status }) {
  const issues = ['REJECTED', 'PENDING'].map(state => ({
    state,
    people: members.filter(member => member.verificationStatus === state)
  })).filter(({ state, people }) => people.length || status === state);

  if (!issues.length) {
    const verified = members.length ? members.every(m => m.verificationStatus === 'VERIFIED') : status === 'VERIFIED';
    return verified && <p className="text-sm text-neutral-300">Team verified</p>;
  }

  return (
    <div role="status" className="mt-3 text-sm">
      {issues.length > 1 && <p className="font-semibold text-amber-300 mb-1">Team verification pending</p>}
      {issues.map(({ state, people }) => (
        <p key={state} className="mb-1">
          <strong className={statusColor[state]}>
            {issues.length > 1 ? verification[state] : 'Team verification ' + verification[state].toLowerCase()}
          </strong>
          {people.length > 0 && <span className="ml-1 text-neutral-200"> {people.map(m => m.name || m.email).join(', ')}</span>}
        </p>
      ))}
      <a className={link + ' underline underline-offset-4'} href="/team?view=verification" target="_blank" rel="noopener noreferrer">
        How to verify your student ID<span className="sr-only"> (opens in a new tab)</span>
      </a>
    </div>
  );
}

function VerificationGuide({ member }) {
  return (
    <article className="max-w-2xl mx-auto text-neutral-300 leading-relaxed">
      <a href="/team" className={link}>Back to team</a>
      <h1 className="mt-4 mb-3 text-3xl font-bold tracking-tight text-white">How to verify your student ID</h1>
      <p>Organizers review each member separately. The code you entered during registration only confirms your email address.</p>
      <h2 className="mt-8 mb-2 text-lg font-semibold text-amber-300">Pending review</h2>
      <p>If you already provided your student ID, wait for the organizers to review it. If you have not provided it or the deadline is close, contact the organizers now.</p>
      <h2 className="mt-8 mb-2 text-lg font-semibold text-red-400">Rejected</h2>
      {member?.verificationStatus === 'REJECTED' && member.rejectionReason && (
        <p className="mb-2 text-white">Reason given for your ID: {member.rejectionReason}</p>
      )}
      <p>Check the reason beside your name on the team page. Correct the issue and ask the organizers for another review.</p>
      <h2 className="mt-8 mb-2 text-lg font-semibold text-white">Contact the organizers</h2>
      <p>Use your registered email address and include your team code. Ask how to share your ID securely. Do not attach it to the email.</p>
      <a className={link + ' underline'} href="mailto:hackathon2027@gcet.ac.in">hackathon2027@gcet.ac.in</a>
      <p className="mt-3">Return to your team and select Refresh to check your status.</p>
    </article>
  );
}

function Roster({ members, email }) {
  return (
    <section aria-labelledby="members">
      <h2 id="members" tabIndex={-1} className="scroll-mt-6 text-xl font-semibold tracking-tight">Team members</h2>
      {!members.length && <p className="mt-3 text-neutral-300">No members to display.</p>}
      <ul className="mt-1 divide-y divide-white/10">
        {members.map(member => (
          <li key={member.memberId || member.email} className="py-4 text-sm leading-relaxed text-neutral-300">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-semibold text-base text-white">
                {member.name}{member.email === email && <span className="text-neutral-300 font-normal"> (you)</span>}
              </h3>
              <span className="shrink-0">{member.role === 'LEADER' ? 'Leader' : 'Member'}</span>
            </div>
            <p>{member.email}</p>
            <p>{[member.branch, member.college].filter(Boolean).join(' · ')}</p>
            <p className="mt-1 text-sm text-neutral-400">
              {dateText(member.joinedAt) && 'Joined ' + dateText(member.joinedAt)}
              {verification[member.verificationStatus] && (
                <span className={statusColor[member.verificationStatus]}>
                  {dateText(member.joinedAt) && ' / '}{verification[member.verificationStatus]}
                </span>
              )}
            </p>
            {member.verificationStatus === 'REJECTED' && member.rejectionReason && (
              <p className="mt-2 text-neutral-200">Reason: {member.rejectionReason}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function TeamDashboard() {
  const { user, loading: authLoading, signOut } = useAuth();
  const [team, setTeam] = useState(null);
  const [phase, setPhase] = useState(null);
  const [loading, setLoading] = useState(true);
  const [teamError, setTeamError] = useState('');
  const [phaseError, setPhaseError] = useState('');
  const [success, setSuccess] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const controller = useRef(null);

  async function load() {
    controller.current?.abort();
    controller.current = new AbortController();
    const { signal } = controller.current;
    setLoading(true);
    setTeamError('');
    setPhaseError('');
    setCopyMessage('');
    try {
      const token = await sessionToken();
      const current = await request('/teams/my-team', token, { signal });
      if (signal.aborted) return;
      if (current === undefined) throw new Error('Team details are unavailable.');
      setTeam(current);
      setPhase(null);
      if (!current) return;
      try {
        const data = await request('/teams/submission?round=' + round, token, { signal });
        if (signal.aborted) return;
        if (typeof data?.submissionOpen !== 'boolean') throw new Error('Submission status is unavailable.');
        setPhase(data);
      } catch (err) {
        if (!signal.aborted) setPhaseError('Could not load submission status. ' + errorText(err));
      }
    } catch (err) {
      if (!signal.aborted) setTeamError(errorText(err));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigateTo('/login');
      return;
    }
    load();
    return () => controller.current?.abort();
  }, [authLoading, user?.id]);

  async function save(path, body, notice, replacing = false) {
    // Block a second submit even before React disables the button.
    if (saving.current) return;
    if (replacing && !window.confirm('Replace your team’s saved submission with these details?')) return;
    saving.current = true;
    setBusy(true);
    setSuccess('');
    try {
      const saved = await request(path, await sessionToken(), { body });
      if (path === '/teams/submission') {
        // The POST returns the saved record. Avoid a second full load during the round.
        if (!saved?.problemStatementId || !saved.githubUrl || !saved.driveUrl) {
          throw new Error('We couldn’t confirm the saved project.');
        }
        setPhase(previous => ({ ...previous, submission: saved }));
        setDrafting(false);
        setEditing(false);
        setSuccess(notice);
        return;
      }
      setSuccess(notice);
      setEditing(false);
      await load();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(team.code);
      setCopyMessage('Copied');
    } catch {
      setCopyMessage('Select the code to copy it manually.');
    }
  }

  async function logout() {
    if (!window.confirm('Sign out? Any unsaved changes will be lost.')) return;
    setBusy(true);
    try {
      await signOut();
      navigateTo('/');
    } catch {
      setLogoutError('Could not sign out. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const members = team?.members || [];
  const isLeader = team?.currentUserRole === 'LEADER';
  const waiting = authLoading || loading;
  const showGuide = new URLSearchParams(window.location.search).get('view') === 'verification';
  const reload = () => {
    if (drafting && !window.confirm('Refresh and discard your unsaved project changes?')) return;
    setDrafting(false);
    setSuccess('');
    load();
  };

  return (
    <div className="keyboard-focus-zone min-h-screen flex flex-col bg-bg-base text-white relative">
      <GlobalPageBackground />
      <header className="relative z-10 bg-bg-base/90 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-x-3">
          <BrandLogo className="min-h-11" />
          <nav className="flex items-center gap-x-4 sm:gap-x-7">
            <a href="/dashboard" className="hidden sm:inline-flex min-h-11 items-center text-sm text-neutral-200 hover:text-white">Personal dashboard</a>
            <a href="/dashboard" className={secondary + ' sm:hidden'}>Dashboard</a>
            <button className={secondary} disabled={busy} onClick={logout}>Sign out</button>
          </nav>
        </div>
      </header>
      <DashboardLayout
        current={showGuide ? '/team?view=verification' : '#overview'}
        links={showGuide
          ? [['/team', 'Team'], ['/team?view=verification', 'Verification']]
          : [['#overview', 'Overview'], ...(!waiting && team && !teamError ? [['#round', 'Submission'], ['#members', 'Members']] : [])]}
      >
        <div id="overview" className="scroll-mt-28" />
        {logoutError && <p role="alert" className="mb-4 text-neutral-200">{logoutError}</p>}
        {success && !phase?.submission && <p role="status" className="mb-4 text-accent-secondary">{success}</p>}
        {waiting ? (
          <TeamLoading />
        ) : showGuide ? (
          <VerificationGuide member={members.find(m => m.email === user?.email)} />
        ) : teamError ? (
          <section>
            <h1 className="mb-3 text-2xl font-bold">Could not load your team</h1>
            <Retry message={teamError} reload={reload} />
          </section>
        ) : !team ? (
          <TeamSetup busy={busy} save={save} reload={reload} />
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 sm:pb-8 border-b border-white/15">
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-4">
                  <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">{team.name}</h1>
                  {!editing && !phaseError && <button className={secondary} disabled={busy} onClick={reload}>Refresh</button>}
                </div>
                <p className="mt-2 text-sm text-neutral-300">
                  {isLeader ? 'Team leader' : 'Team member'} · {members.length} of 6 members{members.length === 6 && ' · Full'}
                </p>
                <TeamVerification members={members} status={team.teamVerificationStatus} />
              </div>
              {team.code && (
                <div className="shrink-0">
                  <p className="text-sm text-neutral-300">Team code</p>
                  <div className="flex items-center gap-5">
                    <span className="font-mono tracking-wider text-xl select-all">{team.code}</span>
                    <button
                      className={link}
                      onClick={copyCode}
                    >
                      Copy code
                    </button>
                  </div>
                  {copyMessage && <p className="text-sm" role="status">{copyMessage}</p>}
                </div>
              )}
            </div>
            <div className="grid md:grid-cols-2 gap-8 md:gap-16 pt-6 sm:pt-8">
              <Submission
                drafting={drafting}
                phase={phase}
                error={phaseError}
                reload={reload}
                isLeader={isLeader}
                busy={busy}
                save={save}
                editing={editing}
                setEditing={setEditing}
                markDraft={setDrafting}
                success={success}
              />
              <Roster members={members} email={user?.email} />
            </div>
          </>
        )}
      </DashboardLayout>
      <EventFooter />
    </div>
  );
}
