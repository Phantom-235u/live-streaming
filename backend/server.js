const dns = require('dns')
dns.setServers(['8.8.8.8', '8.8.4.4'])
require('dotenv').config();
const redisClient = require('./src/config/redis')
const app = require('./src/app');
const connectDB = require('./src/config/db');

const PORT = process.env.PORT || 5000;

connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server  is running on port ${PORT}`);
        })
    })
    .catch((error) => {
        console.error('DB connection failed:', error.message);
        process.exit(1);
    })