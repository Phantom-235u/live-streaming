const express = require('express')
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const {
    getNotifications,
    markAllAsRead,
    markAsRead,
    deleteNotification,
    triggerTestNotification
} = require('../controllers/notification.controller')

// All notification routes are protected
router.use(protect)

router.get('/', getNotifications)
router.put('/read-all', markAllAsRead)
router.post('/test', triggerTestNotification)
router.put('/:id/read', markAsRead)
router.delete('/:id', deleteNotification)

module.exports = router
