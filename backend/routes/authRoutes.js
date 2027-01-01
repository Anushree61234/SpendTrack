import { Router } from 'express'
import { register, login, logout, getCurrentUser } from '../controllers/authController.js'
import { requireAuth } from '../middleware/authMiddleware.js'

const router = Router()

// Authentication routes (scaffolded in Phase 2.1)
router.post('/register', register)
router.post('/login', login)
router.post('/logout', logout)
router.get('/me', requireAuth, getCurrentUser)

export default router

