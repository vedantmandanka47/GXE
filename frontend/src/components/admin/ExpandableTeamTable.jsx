import React, { useState } from 'react';
import {
  ChevronDown,
  Play,
  Copy,
  Check,
  Star,
  Award,
  Users,
  Building,
  FileText,
  ExternalLink,
  XCircle,
  UserCheck
} from 'lucide-react';

const GithubIcon = ({ className = "w-3.5 h-3.5" }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

export default function ExpandableTeamTable({
  teams = [],
  mode = 'ADMIN', // 'ADMIN' | 'SUPERADMIN_GLOBAL' | 'SUPERADMIN_SELECTED'
  teamDetailsCache = {},
  loadingDetails = false,
  onLoadTeamDetails,
  onToggleAdminSelection,
  onToggleFinalSelection,
  onRejectFinalSelection,
  submittingActionId,
  copiedCode,
  onCopyCode
}) {
  const [expandedTeamIds, setExpandedTeamIds] = useState(new Set());

  const toggleExpand = (teamId) => {
    setExpandedTeamIds((prev) => {
      const next = new Set(prev);
      if (next.has(teamId)) {
        next.delete(teamId);
      } else {
        next.add(teamId);
        if (onLoadTeamDetails) {
          onLoadTeamDetails(teamId);
        }
      }
      return next;
    });
  };

  if (teams.length === 0) {
    return (
      <div className="p-12 rounded-2xl bg-bg-surface/80 border border-border-subtle backdrop-blur-xl text-center font-mono text-xs text-neutral-500 shadow-xl">
        No teams found matching current search and filter criteria.
      </div>
    );
  }

  return (
    <div className="w-full space-y-4">
      {/* DESKTOP FULL-WIDTH TABLE (minimalist collapsed view) */}
      <div className="hidden md:block w-full overflow-x-auto rounded-2xl border border-border-subtle bg-bg-surface/80 backdrop-blur-xl shadow-2xl">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead>
            <tr className="border-b border-white/10 bg-neutral-900/90 text-neutral-400 text-[11px] uppercase tracking-wider">
              <th className="py-4 px-4 font-bold">TEAM</th>
              <th className="py-4 px-4 font-bold">PROBLEM STATEMENT</th>
              <th className="py-4 px-4 font-bold">MEMBERS</th>
              <th className="py-4 px-4 font-bold">SELECTION</th>
              <th className="py-4 px-4 font-bold">SELECTED BY</th>
              <th className="py-4 px-4 font-bold">SUBMISSIONS</th>
              <th className="py-4 px-4 font-bold text-right">EXPAND</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {teams.map((team) => {
              const isExpanded = expandedTeamIds.has(team.id);
              const cachedDetail = teamDetailsCache[team.id];
              const detailedTeam = cachedDetail?.team || team;

              const psId = team.problemStatementId || team.submission?.problemStatementId || '—';
              const ghUrl = team.githubUrl || team.submission?.githubUrl || null;
              const drUrl = team.driveUrl || team.submission?.driveUrl || null;

              const status = team.selectionStatus || (
                team.finalSelected ? 'FINAL_ROUND_READY' : team.superAdminRejected ? 'REJECTED' : team.adminSelected ? 'SELECTED' : 'PENDING'
              );

              return (
                <React.Fragment key={team.id}>
                  {/* Main Minimalist Collapsed Table Row */}
                  <tr
                    onClick={() => toggleExpand(team.id)}
                    className={`cursor-pointer transition-colors group ${
                      isExpanded
                        ? 'bg-surface-1/90 border-l-4 border-l-purple-500'
                        : 'hover:bg-white/5'
                    }`}
                  >
                    {/* TEAM (Name only) */}
                    <td className="py-4 px-4">
                      <div className="font-bold text-white text-sm tracking-tight uppercase">
                        {team.name}
                      </div>
                    </td>

                    {/* PROBLEM STATEMENT */}
                    <td className="py-4 px-4">
                      <span className={`font-semibold ${psId !== '—' ? 'text-cyan-300' : 'text-neutral-500'}`}>
                        {psId}
                      </span>
                    </td>

                    {/* MEMBERS */}
                    <td className="py-4 px-4 text-neutral-300 font-semibold">
                      {team.membersCount || team.members?.length || 0} / 6
                    </td>

                    {/* SELECTION STATUS */}
                    <td className="py-4 px-4">
                      <span
                        className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${
                          status === 'FINAL_ROUND_READY'
                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                            : status === 'REJECTED'
                            ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                            : status === 'SELECTED'
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                        }`}
                      >
                        {status === 'FINAL_ROUND_READY' ? 'FINAL ROUND READY' : status}
                      </span>
                    </td>

                    {/* SELECTED BY */}
                    <td className="py-4 px-4">
                      {team.selectedByAdmin ? (
                        <div className="text-purple-300 font-medium text-xs flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 shrink-0 text-purple-400" />
                          <span className="truncate max-w-[140px]">
                            {team.selectedByAdmin.email}
                          </span>
                        </div>
                      ) : (
                        <span className="text-neutral-500 text-xs">—</span>
                      )}
                    </td>

                    {/* SUBMISSIONS (GitHub / video icons) */}
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-1.5">
                        {ghUrl ? (
                          <a
                            href={ghUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white border border-white/10 text-[11px] font-medium transition-colors flex items-center gap-1.5"
                            title="Open GitHub Repository"
                          >
                            <GithubIcon className="w-3.5 h-3.5 text-white" />
                            <span>GitHub</span>
                          </a>
                        ) : null}

                        {drUrl ? (
                          <a
                            href={drUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2 py-1 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 text-[11px] font-medium transition-colors flex items-center gap-1.5"
                            title="Open demo video"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Video</span>
                          </a>
                        ) : null}

                        {!ghUrl && !drUrl && (
                          <span className="text-neutral-500 text-xs">—</span>
                        )}
                      </div>
                    </td>

                    {/* EXPAND */}
                    <td className="py-4 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleExpand(team.id);
                        }}
                        className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 transition-colors"
                        aria-label="Expand team details"
                      >
                        <ChevronDown
                          className={`w-4 h-4 transition-transform duration-200 ${
                            isExpanded ? 'rotate-180 text-purple-400' : ''
                          }`}
                        />
                      </button>
                    </td>
                  </tr>

                  {/* Expanded Downward Content Row */}
                  {isExpanded && (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-6 border-b border-white/10 bg-neutral-950/80 backdrop-blur-md"
                      >
                        <ExpandedRecordContent
                          team={detailedTeam}
                          mode={mode}
                          loading={loadingDetails && !cachedDetail}
                          onToggleAdminSelection={onToggleAdminSelection}
                          onToggleFinalSelection={onToggleFinalSelection}
                          onRejectFinalSelection={onRejectFinalSelection}
                          submittingActionId={submittingActionId}
                          copiedCode={copiedCode}
                          onCopyCode={onCopyCode}
                        />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* MOBILE STACKED CARDS */}
      <div className="block md:hidden space-y-3">
        {teams.map((team) => {
          const isExpanded = expandedTeamIds.has(team.id);
          const cachedDetail = teamDetailsCache[team.id];
          const detailedTeam = cachedDetail?.team || team;

          const psId = team.problemStatementId || team.submission?.problemStatementId || '—';
          const ghUrl = team.githubUrl || team.submission?.githubUrl || null;
          const drUrl = team.driveUrl || team.submission?.driveUrl || null;

          const status = team.selectionStatus || (
            team.finalSelected ? 'FINAL_ROUND_READY' : team.superAdminRejected ? 'REJECTED' : team.adminSelected ? 'SELECTED' : 'PENDING'
          );

          return (
            <div
              key={team.id}
              className={`rounded-2xl border transition-all overflow-hidden bg-bg-surface/80 backdrop-blur-xl shadow-lg font-mono text-xs ${
                isExpanded ? 'border-purple-500' : 'border-border-subtle'
              }`}
            >
              {/* Stacked Compact Header Card */}
              <div
                onClick={() => toggleExpand(team.id)}
                className="p-4 cursor-pointer space-y-3 hover:bg-white/5 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-white uppercase tracking-tight">
                      {team.name}
                    </h3>
                    <p className="text-cyan-300 font-semibold text-xs mt-0.5">
                      PS: {psId}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="p-2 rounded-xl bg-white/5 text-neutral-300 shrink-0"
                    aria-label="Expand team"
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-purple-400' : ''
                      }`}
                    />
                  </button>
                </div>

                <div className="space-y-1 text-neutral-300 text-xs">
                  <p>
                    <span className="text-neutral-500">Members:</span>{' '}
                    <span className="font-semibold text-white">
                      {team.membersCount || team.members?.length || 0} / 6
                    </span>
                  </p>
                  {team.selectedByAdmin && (
                    <p>
                      <span className="text-neutral-500">Selected By:</span>{' '}
                      <span className="text-purple-300 font-medium">{team.selectedByAdmin.email}</span>
                    </p>
                  )}
                </div>

                {/* Status & Submission Buttons */}
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      status === 'FINAL_ROUND_READY'
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                        : status === 'REJECTED'
                        ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                        : status === 'SELECTED'
                        ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                        : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    }`}
                  >
                    {status === 'FINAL_ROUND_READY' ? 'FINAL ROUND READY' : status}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {ghUrl && (
                      <a
                        href={ghUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 rounded bg-neutral-800 text-white text-[10px] font-medium flex items-center gap-1"
                      >
                        <GithubIcon className="w-3 h-3 text-white" />
                        <span>GitHub</span>
                      </a>
                    )}
                    {drUrl && (
                      <a
                        href={drUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 rounded bg-blue-500/10 text-blue-300 border border-blue-500/30 text-[10px] font-medium flex items-center gap-1"
                      >
                        <Play className="w-3 h-3" />
                        <span>Video</span>
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Mobile Expanded Vertically Stacked Content */}
              {isExpanded && (
                <div className="p-4 border-t border-white/10 bg-neutral-950/90">
                  <ExpandedRecordContent
                    team={detailedTeam}
                    mode={mode}
                    loading={loadingDetails && !cachedDetail}
                    onToggleAdminSelection={onToggleAdminSelection}
                    onToggleFinalSelection={onToggleFinalSelection}
                    onRejectFinalSelection={onRejectFinalSelection}
                    submittingActionId={submittingActionId}
                    copiedCode={copiedCode}
                    onCopyCode={onCopyCode}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ExpandedRecordContent({
  team,
  mode,
  loading,
  onToggleAdminSelection,
  onToggleFinalSelection,
  onRejectFinalSelection,
  submittingActionId,
  copiedCode,
  onCopyCode
}) {
  if (loading) {
    return (
      <div className="py-8 text-center font-mono text-xs text-neutral-400 space-y-3">
        <div className="w-8 h-8 rounded-full border-2 border-purple-500 border-t-transparent animate-spin mx-auto" />
        <p>Loading full team record...</p>
      </div>
    );
  }

  if (!team) return null;

  const psId = team.problemStatementId || team.submission?.problemStatementId || null;
  const ghUrl = team.githubUrl || team.submission?.githubUrl || null;
  const drUrl = team.driveUrl || team.submission?.driveUrl || null;
  const subTime = team.submittedAt || team.submission?.submittedAt || null;

  const status = team.selectionStatus || (
    team.finalSelected ? 'FINAL_ROUND_READY' : team.superAdminRejected ? 'REJECTED' : team.adminSelected ? 'SELECTED' : 'PENDING'
  );

  return (
    <div className="space-y-6 text-left font-mono">
      {/* Action Toolbar Header for Expanded Record */}
      <div className="p-4 rounded-xl bg-neutral-900/80 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="text-base font-bold text-white uppercase">{team.name}</h4>
            {onCopyCode && (
              <button
                type="button"
                onClick={() => onCopyCode(team.code)}
                className="px-2.5 py-1 rounded bg-surface-1 border border-white/10 text-accent-secondary text-xs flex items-center gap-1.5 hover:border-accent-secondary/50 transition-colors"
              >
                <span>{team.code}</span>
                {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            )}
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Leader: <span className="text-white font-medium">{team.leader?.name || 'Assigned'}</span> ({team.leader?.email || ''})
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* ADMIN MODE ACTIONS: SELECT / DESELECT TEAM & REJECT TEAM */}
          {mode === 'ADMIN' && (
            <>
              <button
                type="button"
                onClick={() => onToggleAdminSelection && onToggleAdminSelection(team.id)}
                disabled={submittingActionId === 'select-' + team.id}
                className={`w-full md:w-auto px-4 py-2.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg border ${
                  team.adminSelected
                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                    : 'portal-primary text-white border-transparent'
                }`}
              >
                <Star className={`w-4 h-4 ${team.adminSelected ? 'fill-purple-400 text-purple-400' : ''}`} />
                <span>{team.adminSelected ? 'DESELECT TEAM' : 'SELECT TEAM'}</span>
              </button>

              <button
                type="button"
                onClick={() => onRejectFinalSelection && onRejectFinalSelection(team)}
                disabled={submittingActionId === 'reject-' + team.id || team.superAdminRejected}
                className="w-full md:w-auto px-3.5 py-2.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition-colors flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                <span>{team.superAdminRejected ? 'REJECTED' : 'REJECT TEAM'}</span>
              </button>
            </>
          )}

          {/* SUPERADMIN_GLOBAL MODE: READ ONLY! */}
          {mode === 'SUPERADMIN_GLOBAL' && (
            <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-neutral-400 text-xs font-semibold">
              READ-ONLY INSPECTION
            </span>
          )}

          {/* SUPERADMIN_SELECTED MODE: SELECT FOR FINAL ROUND & REJECT */}
          {mode === 'SUPERADMIN_SELECTED' && (
            <>
              <button
                type="button"
                onClick={() => onToggleFinalSelection && onToggleFinalSelection(team.id)}
                disabled={submittingActionId === 'final-' + team.id}
                className={`w-full md:w-auto px-4 py-2.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg border ${
                  team.finalSelected
                    ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                    : 'bg-cyan-500 hover:bg-cyan-600 text-white border-transparent'
                }`}
              >
                <Award className={`w-4 h-4 ${team.finalSelected ? 'text-cyan-300' : ''}`} />
                <span>
                  {team.finalSelected ? 'FINAL ROUND READY' : 'SELECT FOR FINAL ROUND'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onRejectFinalSelection && onRejectFinalSelection(team)}
                disabled={submittingActionId === 'reject-' + team.id || team.superAdminRejected}
                className="w-full md:w-auto px-3.5 py-2.5 rounded-xl font-mono text-xs font-bold uppercase tracking-wider bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition-colors flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-4 h-4" />
                <span>{team.superAdminRejected ? 'REJECTED' : 'REJECT'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 1. TEAM INFORMATION */}
      <div className="p-5 rounded-xl bg-neutral-900/60 border border-white/5 space-y-3">
        <h4 className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2">
          <Building className="w-4 h-4 text-accent-primary" />
          <span>Team Information</span>
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-neutral-500 text-[10px] uppercase block">Team Name</span>
            <span className="text-white font-semibold">{team.name}</span>
          </div>

          <div>
            <span className="text-neutral-500 text-[10px] uppercase block">Team Code</span>
            <span className="text-accent-secondary font-semibold">{team.code}</span>
          </div>

          <div>
            <span className="text-neutral-500 text-[10px] uppercase block">College / Institute</span>
            <span className="text-white font-medium">
              {team.leader?.college || team.members?.[0]?.registration?.college || team.college || 'N/A'}
            </span>
          </div>

          <div>
            <span className="text-neutral-500 text-[10px] uppercase block">Created Date</span>
            <span className="text-neutral-300">
              {team.createdAt ? new Date(team.createdAt).toLocaleDateString() : 'N/A'}
            </span>
          </div>
        </div>

        {/* Selection Status & Attribution Bar */}
        <div className="flex items-center gap-4 flex-wrap pt-3 border-t border-white/5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-neutral-500">Selection Status:</span>
            <span
              className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                status === 'FINAL_ROUND_READY'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : status === 'REJECTED'
                  ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                  : status === 'SELECTED'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
              }`}
            >
              {status === 'FINAL_ROUND_READY' ? 'FINAL ROUND READY' : status}
            </span>
          </div>

          {team.selectedByAdmin && (
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-500">Selected By:</span>
              <span className="text-purple-300 font-semibold flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>{team.selectedByAdmin.email}</span>
              </span>
            </div>
          )}

          {team.rejectedByAdmin && (
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-500">Rejected By:</span>
              <span className="text-red-400 font-semibold flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-red-400" />
                <span>{team.rejectedByAdmin.email}</span>
              </span>
              {team.rejectedAt && (
                <span className="text-neutral-400 text-[11px]">
                  ({new Date(team.rejectedAt).toLocaleString()})
                </span>
              )}
            </div>
          )}

          {team.superAdminRejected && team.rejectionReason && (
            <div className="flex items-center gap-1.5">
              <span className="text-neutral-500">Rejection Reason:</span>
              <span className="text-red-400 font-medium">{team.rejectionReason}</span>
            </div>
          )}
        </div>
      </div>

      {/* 2. MEMBERS TABLE */}
      <div className="p-5 rounded-xl bg-neutral-900/60 border border-white/5 space-y-4">
        <h4 className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2">
          <Users className="w-4 h-4 text-accent-secondary" />
          <span>Members Table ({team.members?.length || 0})</span>
        </h4>

        {/* Desktop Members Table */}
        <div className="hidden sm:block overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-neutral-900/80 text-neutral-400 text-[10px] uppercase">
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Name</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Enrollment / ID</th>
                <th className="py-3 px-3">College</th>
                <th className="py-3 px-3">Branch</th>
                <th className="py-3 px-3">Mobile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(team.members || []).map((m, idx) => {
                const reg = m.registration || {};
                const isLeader = m.role === 'LEADER';
                return (
                  <tr key={m.id || idx} className="hover:bg-white/5">
                    <td className="py-2.5 px-3">
                      {isLeader ? (
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          LEADER
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-neutral-800 text-neutral-400">
                          MEMBER
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-white font-medium">{reg.name || 'Member'}</td>
                    <td className="py-2.5 px-3 text-neutral-300">{reg.email || 'N/A'}</td>
                    <td className="py-2.5 px-3 text-neutral-300">{reg.enrollmentNumber || 'N/A'}</td>
                    <td className="py-2.5 px-3 text-neutral-300">{reg.college || 'N/A'}</td>
                    <td className="py-2.5 px-3 text-neutral-300">{reg.branch || 'N/A'}</td>
                    <td className="py-2.5 px-3 text-neutral-300">{reg.mobileNumber || 'N/A'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Members List */}
        <div className="block sm:hidden space-y-2.5">
          {(team.members || []).map((m, idx) => {
            const reg = m.registration || {};
            const isLeader = m.role === 'LEADER';
            return (
              <div key={m.id || idx} className="p-3 rounded-lg bg-neutral-900/90 border border-white/5 space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-white font-bold">{reg.name || 'Member'}</span>
                  {isLeader ? (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      LEADER
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-neutral-800 text-neutral-400">
                      MEMBER
                    </span>
                  )}
                </div>
                <p className="text-neutral-400 text-[11px]">{reg.email}</p>
                <div className="grid grid-cols-2 gap-1 text-[11px] text-neutral-300 pt-1 border-t border-white/5">
                  <p><span className="text-neutral-500">ID:</span> {reg.enrollmentNumber || 'N/A'}</p>
                  <p><span className="text-neutral-500">Phone:</span> {reg.mobileNumber || 'N/A'}</p>
                  <p><span className="text-neutral-500">Branch:</span> {reg.branch || 'N/A'}</p>
                  <p><span className="text-neutral-500">College:</span> {reg.college || 'N/A'}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. PROBLEM STATEMENT & SUBMISSION INFORMATION */}
      <div className="p-5 rounded-xl bg-neutral-900/60 border border-white/5 space-y-4">
        <h4 className="text-xs font-bold text-neutral-400 uppercase tracking-widest flex items-center gap-2">
          <FileText className="w-4 h-4 text-purple-400" />
          <span>Problem Statement & Submission Details</span>
        </h4>

        <div className="p-4 rounded-xl bg-neutral-900/90 border border-white/10 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-neutral-400">Problem Statement ID:</span>
            <span className="font-bold text-cyan-300 text-sm">
              {psId || 'NOT SELECTED'}
            </span>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <span className="text-neutral-400">Submission Status:</span>
            <span
              className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                ghUrl || drUrl
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : 'bg-neutral-800 text-neutral-400'
              }`}
            >
              {ghUrl || drUrl ? 'SUBMITTED' : 'NOT SUBMITTED'}
            </span>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <span className="text-neutral-400">GitHub Repository:</span>
            {ghUrl ? (
              <a
                href={ghUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white hover:text-cyan-300 font-semibold flex items-center gap-1.5 transition-colors"
              >
                <GithubIcon className="w-3.5 h-3.5 text-white" />
                <span>Open Repository</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span className="text-neutral-500">Not submitted</span>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <span className="text-neutral-400">Demo video:</span>
            {drUrl ? (
              <a
                href={drUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-300 hover:underline font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Open Submission</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span className="text-neutral-500">Not submitted</span>
            )}
          </div>

          {subTime && (
            <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
              <span className="text-neutral-500">Submitted At:</span>
              <span className="text-neutral-300">
                {new Date(subTime).toLocaleString()}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
