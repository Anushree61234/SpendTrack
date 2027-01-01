/**
 * SpendTrack — Authentication Service (Phase 2.1 Scaffold)
 *
 * Full registration, login, and password verification logic will be
 * implemented in Phase 2.2+.
 */

/**
 * Strips sensitive fields (such as password_hash) before returning a user
 * object in any API response or storing user details.
 *
 * @param {object|null} user
 * @returns {object|null}
 */
export function sanitizeUser(user) {
  if (!user) return null
  const { password_hash: _ignored, ...safeUser } = user
  return safeUser
}

