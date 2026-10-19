const { Queue } = require('bullmq');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const connection = {
    host: process.env.REDIS_HOST,
    port: parseInt(process.env.REDIS_PORT),
    password: process.env.REDIS_PASSWORD,
    maxRetriesPerRequest: null
};

async function checkJobs() {
    console.log('Connecting to Redis to check BullMQ jobs...');
    const myQueue = new Queue('stream-events', { connection });
    
    const active = await myQueue.getJobs(['active']);
    const completed = await myQueue.getJobs(['completed']);
    const failed = await myQueue.getJobs(['failed']);
    
    console.log(`--- BullMQ Queue Status ---`);
    console.log(`Active Jobs: ${active.length}`);
    console.log(`Completed Jobs: ${completed.length}`);
    console.log(`Failed Jobs: ${failed.length}`);
    
    if (completed.length > 0) {
        console.log('\nLast Completed Job:');
        const lastJob = completed[completed.length - 1];
        console.log(`Name: ${lastJob.name}`);
        console.log(`Data:`, lastJob.data);
    }
    
    if (failed.length > 0) {
        console.log('\nLast Failed Job:');
        const lastFailed = failed[failed.length - 1];
        console.log(`Name: ${lastFailed.name}`);
        console.log(`Reason: ${lastFailed.failedReason}`);
    }
    
    process.exit(0);
}

checkJobs().catch(console.error);
