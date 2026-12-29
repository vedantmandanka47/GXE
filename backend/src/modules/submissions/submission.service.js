const { prisma } = require('../../config/db');
const { parseRound, getSubmissionConfig, withRound, fail, code } = require('./round.service');

async function membership(db, appUser, round) {
  const registration = await db.registration.findFirst({
    where: { OR: [{ supabaseUserId: appUser.supabaseUserId }, { email: appUser.email }] }
  });
  const member = registration && await db.teamMember.findFirst({
    where: { registrationId: registration.id }, include: { team: true }
  });
  const team = member?.team || (registration && await db.team.findFirst({
    where: { leaderId: registration.id }
  }));
  if (round === 'ROUND_2' && !team?.finalSelected) fail(403, 'Only finalists can access the final round.');
  return { registration, team };
}

async function getTeamSubmission(appUser, value) {
  const round = parseRound(value);
  const { registration, team } = await membership(prisma, appUser, round);
  const phase = await getSubmissionConfig(round, false);
  return {
    ...phase, finalSelected: Boolean(team?.finalSelected),
    isRegistered: Boolean(registration), isLeader: Boolean(team && team.leaderId === registration.id),
    team: team ? { id: team.id, name: team.name, code: team.code, leaderId: team.leaderId } : null,
    submission: team ? await prisma.teamSubmission.findUnique({
      where: { teamId_round: { teamId: team.id, round } }
    }) : null
  };
}

// Reject malformed input that URL would silently repair, such as https:///host.
function parseVideoLink(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^https:\/\/[^/?#]/i.test(text) || /[\s\\\x00-\x1f\x7f]|%(?![\da-f]{2})/i.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.username || url.password || !url.hostname || /(^\.|\.\.)/.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}

function validateLinks(githubUrl, driveUrl) {
  const cleanGithubUrl = String(githubUrl || '').trim();

  try {
    const gUrl = new URL(cleanGithubUrl);
    const hostname = gUrl.hostname.toLowerCase().replace(/\.$/, '');
    if (gUrl.protocol !== 'https:' || hostname !== 'github.com') {
      throw new Error();
    }
  } catch {
    const error = new Error('A valid HTTPS GitHub repository URL is required (e.g. https://github.com/org/repo).');
    error.statusCode = 400;
    throw error;
  }

  if (!parseVideoLink(driveUrl)) fail(400, 'Enter a valid HTTPS demo video link.');

  return { githubUrl: cleanGithubUrl, driveUrl: driveUrl.trim() };
}

async function submitTeamProject({ round: value, problemStatementId, githubUrl, driveUrl }, appUser) {
  const round = parseRound(value);
  return withRound(round, null, async (tx, config) => {
    if (!config?.submissionOpen) fail(400, 'Team submissions are currently closed.');
    const { registration, team } = await membership(tx, appUser, round);
    if (!registration || !team) fail(404, 'Team registration not found.');
    if (team.leaderId !== registration.id) fail(403, 'Only the team leader can submit.');
    if (typeof problemStatementId !== 'string' || !problemStatementId) fail(400, 'Select a problem statement.');
    const file = await tx.roundProblem.findUnique({ where: { id: problemStatementId } });
    if (!file || file.round !== round) fail(400, 'Choose a published problem for this round.');
    const where = { teamId_round: { teamId: team.id, round } };
    const legacy = file.id === 'virtual-shared' && await tx.teamSubmission.findUnique({ where });
    const data = {
      ...validateLinks(githubUrl, driveUrl), submittedById: registration.id, problemId: file.id,
      problemStatementId: legacy?.problemId === file.id ? legacy.problemStatementId : code(file)
    };
    return tx.teamSubmission.upsert({ where, create: { teamId: team.id, round, ...data }, update: data });
  });
}

module.exports = { getTeamSubmission, submitTeamProject };
