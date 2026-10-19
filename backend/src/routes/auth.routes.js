const express = require('express');
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const validate = require('../middlewares/validate.middleware')
const { registerSchema, loginSchema } = require('../validators/auth.validator')
const { authLimiter } = require('../middlewares/rateLimiter.middleware')
const { register, login, logout, getMe } = require('../controllers/auth.controller')

router.post('/register', authLimiter, validate(registerSchema), register)

router.post('/login', authLimiter, validate(loginSchema), login)

router.get('/me', protect, getMe)

router.post('/logout', protect, logout)



module.exports = router