const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path')
const authRouter = require('./routes/auth.routes')
const streamRoutes = require('./routes/stream.routes')
const userRoutes = require('./routes/user.routes')
const commentRoutes = require('./routes/comment.routes')
const notificationRoutes = require('./routes/notification.routes')
const errorHandler = require('./middlewares/errorhandler')


const app = express();


app.use(helmet({ crossOriginResourcePolicy: false })); // crossOriginResourcePolicy off — HLS files browser mein load ho sakein
app.use(cors());
app.use(morgan('dev')); // print every http request in terminal
app.use(express.json());
app.use(express.urlencoded({ extended: true }));//to parse html form data into json format and use true to parse nested object 

// HLS static files serve karo — /hls/live/{streamKey}/index.m3u8
// Frontend isko use karega video play karne ke liye
// IMPORTANT: no-cache headers zaroori hain — warna browser/Express purani m3u8 (with #EXT-X-ENDLIST) cache kar leta hai
// Aur naya stream shuru hone pe bhi purani ended playlist serve hoti hai → video loop hota hai
app.use('/hls', express.static(path.join(__dirname, '../public/hls'), {
    maxAge: 0,          // Browser cache mein 0 seconds ke liye rakho
    etag: false,        // ETag off — 304 Not Modified response nahi aana chahiye
    setHeaders: (res, filePath) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate')
        res.setHeader('Pragma', 'no-cache')
        res.setHeader('Expires', '0')
    }
}))

app.use('/api/v1/auth', authRouter)
app.use('/api/v1/streams', streamRoutes)
app.use('/api/v1/users', userRoutes)
app.use('/api/v1/comments', commentRoutes)
app.use('/api/v1/notifications', notificationRoutes)
app.use(errorHandler)


module.exports = app;
