const express = require('express');
const router = express.Router()
const protect = require('../middlewares/auth.middleware')
const { createStream, getAllStreams, getStreamById, endStream } = require('../controllers/stream.controller');


router.post('/', protect, createStream)

router.get('/', getAllStreams)

router.get('/:id', getStreamById)

router.delete('/:id', protect, endStream)


module.exports = router