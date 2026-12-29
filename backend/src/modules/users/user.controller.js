const userService = require('./user.service');

async function getMe(req, res) {
  try {
    await userService.getOrCreateAppUser(req.user);
    const profile = await userService.getCurrentUserProfile(req.user.id);
    return res.status(200).json({
      success: true,
      data: profile
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve user profile.'
    });
  }
}

module.exports = {
  getMe
};
