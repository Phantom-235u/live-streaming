const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const authRouter = require('./routes/auth.routes')
const streamRoutes = require('./routes/stream.routes')
const errorHandler = require('./middlewares/errorhandler')


const app = express();


app.use(helmet()); //security headers lagata ha automatically
app.use(cors());
app.use(morgan('dev')); // print every http request in terminal
app.use(express.json());
app.use(express.urlencoded({ extended: true }));//to parse html form data into json format and use true to parse nested object 
app.use('/api/v1/auth', authRouter)
app.use('/api/v1/streams', streamRoutes)
app.use(errorHandler)


module.exports = app;
