const express = require('express');
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const { createStream, getAllStreams, getStreamById, endStream } = require('../controllers/stream.controller');


router.post('/streams', protect, createStream)

router.get('/streams', getAllStreams)

router.get('/streams/:id', getStreamById)

router.delete('/streams/:id', protect, endStream)


module.exports = router