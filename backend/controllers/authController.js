/**
 * SpendTrack — Authentication Controller (Phase 2.1 Scaffold)
 *
 * Route handlers are scaffolded here. Complete registration, login,
 * logout, and session user retrieval will be implemented in Phase 2.2+.
 */

export async function register(req, res) {
  res.status(501).json({
    success: false,
    message: 'Registration endpoint is scaffolded (Phase 2.1) and will be implemented in Phase 2.2.',
  })
}

export async function login(req, res) {
  res.status(501).json({
    success: false,
    message: 'Login endpoint is scaffolded (Phase 2.1) and will be implemented in Phase 2.3.',
  })
}

export async function logout(req, res) {
  res.status(501).json({
    success: false,
    message: 'Logout endpoint is scaffolded (Phase 2.1) and will be implemented in Phase 2.3.',
  })
}

export async function getCurrentUser(req, res) {
  res.status(501).json({
    success: false,
    message: 'Current user endpoint is scaffolded (Phase 2.1) and will be implemented in Phase 2.3.',
  })
}

