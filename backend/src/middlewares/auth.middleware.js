const { supabaseAdmin } = require('../config/supabase');
const userService = require('../modules/users/user.service');

function rejectDisabledAppUser(req, res) {
  if (req.appUser?.pendingEditId) {
    res.status(503).json({ success: false, message: 'Account update pending. Try again later or contact the organizers.' });
    return true;
  }
  if (req.appUser?.status !== 'DISABLED') return false;

  res.status(403).json({
    success: false,
    message: 'Forbidden. Your account has been disabled. Please contact an administrator.'
  });
  return true;
}

/**
 * Middleware to authenticate requests using Supabase Auth JWT
 * Reads 'Authorization: Bearer <token>' and validates it against Supabase Auth.
 * Also resolves and attaches authoritative database-backed AppUser to req.appUser.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;

    if (!authHeader) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required. Missing Authorization header.'
      });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1].trim()) {
      return res.status(401).json({
        success: false,
        message: 'Invalid Authorization format. Expected Bearer <token>.'
      });
    }

    const token = parts[1].trim();

    // Verify token using official Supabase getUser API
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired authentication token.'
      });
    }

    // Attach authenticated identity to req.user
    req.user = {
      id: user.id,
      email: user.email,
      phone: user.phone,
      phone_confirmed_at: user.phone_confirmed_at,
      user_metadata: user.user_metadata || {},
      app_metadata: user.app_metadata || {}
    };
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Authentication failed.'
    });
  }

  try {
    if (!req.appUser) {
      req.appUser = await userService.getOrCreateAppUser(req.user);
    }
  } catch (err) {
    console.error('authenticate: Error resolving user profile for', req.user.id, err);
    return res.status(500).json({
      success: false,
      message: 'Failed to resolve user profile.'
    });
  }

  if (rejectDisabledAppUser(req, res)) return;
  next();
}

/**
 * Ensures the authoritative database AppUser is attached to req.appUser.
 *
 * `authenticate` normally resolves the AppUser first; this middleware retains
 * the resolution step for routes that need it independently.
 */
async function attachAppUser(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    if (!req.appUser) {
      req.appUser = await userService.getOrCreateAppUser(req.user);
    }

    if (rejectDisabledAppUser(req, res)) return;
    next();
  } catch (err) {
    console.error('attachAppUser: Error resolving user profile for', req.user?.id, err);
    return res.status(500).json({
      success: false,
      message: 'Failed to resolve user profile.'
    });
  }
}

/**
 * Authorization middleware enforcing required application role.
 * Resolves authoritative database AppUser lazily.
 * SUPER_ADMIN automatically satisfies ADMIN checks.
 */
function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.'
      });
    }

    try {
      if (!req.appUser) {
        req.appUser = await userService.getOrCreateAppUser(req.user);
      }
    } catch (err) {
      console.error('requireRole: Error resolving user authorization profile for', req.user?.id, err);
      return res.status(500).json({
        success: false,
        message: 'Failed to resolve user authorization profile.'
      });
    }

    if (rejectDisabledAppUser(req, res)) return;

    const userRole = req.appUser.role;

    // SUPER_ADMIN automatically satisfies ADMIN requirement
    const effectiveRoles = new Set(allowedRoles);
    if (allowedRoles.includes('ADMIN')) {
      effectiveRoles.add('SUPER_ADMIN');
    }

    if (!effectiveRoles.has(userRole)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden. Insufficient permissions for this resource.'
      });
    }

    next();
  };
}

module.exports = {
  authenticate,
  attachAppUser,
  requireRole
};

