const express = require('express');
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const { register, login, logout, getMe } = require('../controllers/auth.controller')


router.post('/register', register)

router.post('/login', login)

router.get('/me', protect, getMe)

router.post('/logout', protect, logout)



module.exports = router