const submissionService = require('./submission.service');

async function getSubmission(req, res) {
  try {
    const result = await submissionService.getTeamSubmission(req.appUser, req.query.round);
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch team submission.'
    });
  }
}

async function createOrUpdateSubmission(req, res) {
  try {
    const { round, problemStatementId, githubUrl, driveUrl } = req.body;
    const submission = await submissionService.submitTeamProject(
      { round, problemStatementId, githubUrl, driveUrl },
      req.appUser
    );
    return res.status(200).json({
      success: true,
      message: 'Team submission updated successfully.',
      data: submission
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update submission.'
    });
  }
}

module.exports = {
  getSubmission,
  createOrUpdateSubmission
};
