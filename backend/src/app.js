const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const errorHandler = require('./middlewares/errorhandler')


const app = express();


app.use(helmet()); //security headers lagata ha automatically
app.use(cors());
app.use(morgan('dev')); // print every http request in terminal
app.use(express.json());
app.use(express.urlencoded({ extended: true }));//to parse html form data into json format and use true to parse nested object 
app.use(errorHandler)


module.exports = app;
