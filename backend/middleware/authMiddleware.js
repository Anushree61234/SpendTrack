/**
 * SpendTrack — Authentication Middleware (Phase 2.1)
 *
 * Protects routes that require an active authenticated session.
 */

export function requireAuth(req, res, next) {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please log in.',
    })
  }
  return next()
}

