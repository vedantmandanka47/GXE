const rounds = require('../submissions/round.service');
const superadminService = require('./superadmin.service');
const adminService = require('../admin/admin.service');

async function getUsers(req, res) {
  try {
    const { role } = req.query;
    const users = await superadminService.listUsers(role);
    return res.status(200).json({
      success: true,
      data: users
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to list staff accounts.'
    });
  }
}

async function createAdmin(req, res) {
  try {
    const { email, password } = req.body;
    const adminUser = await superadminService.createAdmin(email, password, req.appUser);
    return res.status(201).json({
      success: true,
      message: 'Admin account created and provisioned successfully.',
      data: adminUser
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to create admin account.'
    });
  }
}

async function getAllTeams(req, res) {
  try {
    const teams = await superadminService.listAllTeams();
    return res.status(200).json({
      success: true,
      data: teams
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to list all teams.'
    });
  }
}

async function updateUserRole(req, res) {
  try {
    const { userId } = req.params;
    const { role } = req.body;
    const updated = await superadminService.updateUserRole(userId, role, req.appUser);
    return res.status(200).json({
      success: true,
      message: `User role updated to ${role} successfully.`,
      data: updated
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update user role.'
    });
  }
}

async function updateUserStatus(req, res) {
  try {
    const { userId } = req.params;
    const { status } = req.body;
    const updated = await superadminService.updateUserStatus(userId, status, req.appUser);
    return res.status(200).json({
      success: true,
      message: `User account status updated to ${status} successfully.`,
      data: updated
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update user account status.'
    });
  }
}

async function getAuditLogs(req, res) {
  try {
    const limit = parseInt(req.query.limit, 10) || 100;
    const logs = await superadminService.getAuditLogs(limit);
    return res.status(200).json({
      success: true,
      data: logs
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch audit logs.'
    });
  }
}

async function getSystemAuditLogs(req, res) {
  try {
    const limit = parseInt(req.query.limit, 10) || 100;
    const logs = await superadminService.getSystemAuditLogs(limit);
    return res.status(200).json({
      success: true,
      data: logs
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch system audit logs.'
    });
  }
}

async function deleteUserAccount(req, res) {
  try {
    const { userId } = req.params;
    const { reason, confirmEmail } = req.body;
    const result = await superadminService.deleteUserAccount(userId, { reason, confirmEmail }, req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Member account permanently deleted.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to delete member account.'
    });
  }
}

async function toggleFinalSelection(req, res) {
  try {
    const { teamId } = req.params;
    const { selected } = req.body;
    const result = await adminService.toggleFinalSelection(teamId, selected, req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Final selection updated.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update final selection.'
    });
  }
}

async function rejectTeam(req, res) {
  try {
    const { teamId } = req.params;
    const { reason } = req.body;
    const result = await adminService.rejectTeamFinal(teamId, reason, req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Team rejected from final round consideration.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to reject team.'
    });
  }
}

async function getSubmissionConfig(req, res) {
  try {
    const config = await rounds.getSubmissionConfig(req.query.round);
    return res.status(200).json({
      success: true,
      data: config
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to fetch submission config.'
    });
  }
}

async function openSubmissions(req, res) {
  try {
    const config = await rounds.openSubmissions(req.appUser, req.body?.round);
    return res.status(200).json({
      success: true,
      message: 'Team submission phase is now OPEN.',
      data: config
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to open team submission phase.'
    });
  }
}

async function closeSubmissions(req, res) {
  try {
    const config = await rounds.closeSubmissions(req.appUser, req.body?.round);
    return res.status(200).json({
      success: true,
      message: 'Team submission phase is now CLOSED.',
      data: config
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to close team submission phase.'
    });
  }
}

async function uploadProblemStatementPdf(req, res) {
  try {
    const config = await rounds.uploadProblemStatementPdf(req.file, req.appUser, req.body);
    return res.status(200).json({
      success: true,
      message: 'Problem Statement PDF uploaded successfully.',
      data: config
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to upload Problem Statement PDF.'
    });
  }
}

async function removeProblemStatementPdf(req, res) {
  try {
    const data = await rounds.removeProblemStatementPdf(req.appUser, req.query.round, req.params.id);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
}

module.exports = {
  removeProblemStatementPdf,
  getUsers,
  createAdmin,
  getAllTeams,
  updateUserRole,
  updateUserStatus,
  deleteUserAccount,
  getAuditLogs,
  getSystemAuditLogs,
  toggleFinalSelection,
  rejectTeam,
  getSubmissionConfig,
  openSubmissions,
  closeSubmissions,
  uploadProblemStatementPdf
};
