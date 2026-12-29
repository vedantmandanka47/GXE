const evaluatorService = require('./evaluator.service');

// ============================================================================
// EVALUATOR CONTROLLERS
// ============================================================================

async function getProfile(req, res) {
  try {
    const profile = await evaluatorService.getEvaluatorProfile(req.appUser);
    return res.status(200).json({
      success: true,
      data: profile
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch evaluator profile.'
    });
  }
}

async function getAssignedTeams(req, res) {
  try {
    const teams = await evaluatorService.getAssignedTeams(req.appUser);
    return res.status(200).json({
      success: true,
      data: teams
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch assigned teams.'
    });
  }
}

async function getTeamForEvaluation(req, res) {
  try {
    const { teamId } = req.params;
    const teamData = await evaluatorService.getTeamForEvaluation(req.appUser, teamId);
    return res.status(200).json({
      success: true,
      data: teamData
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch team for evaluation.'
    });
  }
}

async function saveEvaluationDraft(req, res) {
  try {
    const { teamId } = req.params;
    const { scores, feedback } = req.body;
    const result = await evaluatorService.saveEvaluation(req.appUser, teamId, {
      scores,
      criteriaRevision: req.body.criteriaRevision,
      feedback,
      finalize: false
    });
    return res.status(200).json({
      success: true,
      message: 'Evaluation draft saved successfully.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      period: err.period,
      message: err.message || 'Failed to save evaluation draft.'
    });
  }
}

async function finalizeEvaluation(req, res) {
  try {
    const { teamId } = req.params;
    const { scores, feedback } = req.body;
    const result = await evaluatorService.saveEvaluation(req.appUser, teamId, {
      scores,
      criteriaRevision: req.body.criteriaRevision,
      feedback,
      finalize: true
    });
    return res.status(200).json({
      success: true,
      message: 'Evaluation submitted and finalized successfully.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      period: err.period,
      message: err.message || 'Failed to finalize evaluation.'
    });
  }
}

// ============================================================================
// ADMIN EVALUATOR ASSIGNMENT CONTROLLERS
// ============================================================================

async function getEvaluators(req, res) {
  try {
    const { round } = req.query;
    const evaluators = await evaluatorService.listEvaluators(round);
    return res.status(200).json({
      success: true,
      data: evaluators
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to list evaluators.'
    });
  }
}

async function getAssignments(req, res) {
  try {
    const { round, evaluatorId, teamId } = req.query;
    const assignments = await evaluatorService.listAssignments({ round, evaluatorId, teamId });
    return res.status(200).json({
      success: true,
      data: assignments
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to list evaluator assignments.'
    });
  }
}

async function assignTeams(req, res) {
  try {
    const { evaluatorId, teamIds, round } = req.body;
    const result = await evaluatorService.assignTeamsToEvaluator({
      evaluatorId,
      teamIds,
      round,
      adminAppUser: req.appUser
    });
    return res.status(200).json({
      success: true,
      message: `Successfully assigned ${result.assignedCount} team(s) to evaluator.`,
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      success: false,
      message: err.message || 'Failed to assign teams to evaluator.'
    });
  }
}

async function deleteAssignment(req, res) {
  try {
    const { assignmentId } = req.params;
    const result = await evaluatorService.removeAssignment(assignmentId, req.appUser);
    return res.status(200).json({
      success: true,
      message: result.message
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to remove assignment.'
    });
  }
}

async function createEvaluator(req, res) {
  try {
    const { name, email, role, password } = req.body;
    const evaluator = await evaluatorService.createEvaluator({
      name,
      email,
      role,
      password,
      adminAppUser: req.appUser
    });
    return res.status(201).json({
      success: true,
      message: `Evaluator account (${evaluator.role}) created successfully for ${evaluator.email}.`,
      data: evaluator
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to create evaluator account.'
    });
  }
}

module.exports = {
  getProfile,
  getAssignedTeams,
  getTeamForEvaluation,
  saveEvaluationDraft,
  finalizeEvaluation,
  getEvaluators,
  getAssignments,
  assignTeams,
  deleteAssignment,
  createEvaluator
};
