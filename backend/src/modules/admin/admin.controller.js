const adminService = require('./admin.service');

async function getAssignedTeams(req, res) {
  try {
    const teams = await adminService.getAssignedTeams(req.appUser);
    return res.status(200).json({
      success: true,
      data: teams
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to retrieve assigned teams.'
    });
  }
}

async function getTeamDetails(req, res) {
  try {
    const { teamId } = req.params;
    const details = await adminService.getAssignedTeamDetails(teamId, req.appUser);
    return res.status(200).json({
      success: true,
      data: details
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to retrieve team details.'
    });
  }
}

async function verifyMember(req, res) {
  try {
    const { registrationId } = req.params;
    const result = await adminService.verifyRegistration(registrationId, req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Student ID card verified successfully.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to verify member ID card.'
    });
  }
}

async function rejectMember(req, res) {
  try {
    const { registrationId } = req.params;
    const { reason } = req.body;
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required.'
      });
    }
    const result = await adminService.rejectRegistration(registrationId, reason.trim(), req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Student ID card rejected.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to reject member ID card.'
    });
  }
}

async function getMemberIdCard(req, res) {
  try {
    const { registrationId } = req.params;
    const result = await adminService.getRegistrationIdCardSignedUrl(registrationId, req.appUser);
    return res.status(200).json({
      success: true,
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to generate signed ID card URL.'
    });
  }
}

async function moveMember(req, res) {
  try {
    const { memberId, targetTeamCode, replacementLeaderId } = req.body;
    const result = await adminService.moveTeamMember({
      memberId,
      targetTeamCode,
      replacementLeaderId,
      actorAppUser: req.appUser
    });
    return res.status(200).json({
      success: true,
      message: 'Team member successfully transferred to target team.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to move team member.'
    });
  }
}

async function removeMember(req, res) {
  try {
    const { memberId, reason, replacementLeaderId } = req.body;
    const result = await adminService.removeTeamMember({
      memberId,
      reason,
      replacementLeaderId,
      actorAppUser: req.appUser
    });
    return res.status(200).json({
      success: true,
      message: 'Member removed from team.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to remove member from team.'
    });
  }
}

async function reassignTeamLeader(req, res) {
  try {
    const { teamId } = req.params;
    const { newLeaderId } = req.body;
    const result = await adminService.reassignTeamLeader({
      teamId,
      newLeaderId,
      actorAppUser: req.appUser
    });
    return res.status(200).json({
      success: true,
      message: 'Team leader reassigned successfully.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to reassign team leader.'
    });
  }
}

async function rejectTeam(req, res) {
  try {
    const { teamId } = req.params;
    const { reason } = req.body;
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required.'
      });
    }
    const details = await adminService.rejectTeamFinal(teamId, reason.trim(), req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Team rejected successfully.',
      data: details
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to reject team.'
    });
  }
}

async function toggleTeamSelection(req, res) {
  try {
    const { teamId } = req.params;
    const { selected } = req.body;
    const result = await adminService.toggleTeamSelection(teamId, selected, req.appUser);
    return res.status(200).json({
      success: true,
      message: 'Team selection updated.',
      data: result
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to update team selection.'
    });
  }
}

async function searchMembers(req, res) {
  try {
    const { query, q, status } = req.query;
    const searchString = query || q || '';
    if (req.query.page !== undefined) {
      const { page } = req.query;
      if (typeof page !== 'string' || !/^[1-9]\d{0,7}$/.test(page)) {
        return res.status(400).json({ success: false, message: 'Invalid member page.' });
      }
      const result = await adminService.searchMembers(searchString, status || 'ALL', req.appUser, Number(page));
      return res.json({ success: true, ...result });
    }
    const results = await adminService.searchMembers(searchString, status || 'ALL', req.appUser);
    return res.status(200).json({
      success: true,
      data: results
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to search members.'
    });
  }
}

async function searchDestinationTeams(req, res) {
  try {
    const { query, q } = req.query;
    const searchString = query || q || '';
    const results = await adminService.searchDestinationTeams(searchString, req.appUser);
    return res.status(200).json({
      success: true,
      data: results
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || 'Failed to search destination teams.'
    });
  }
}

module.exports = {
  getAssignedTeams,
  getTeamDetails,
  verifyMember,
  rejectMember,
  getMemberIdCard,
  moveMember,
  removeMember,
  reassignTeamLeader,
  rejectTeam,
  toggleTeamSelection,
  searchMembers,
  searchDestinationTeams
};
