const NodeMediaServer = require('node-media-server')
const User = require('../models/user.model')
const Stream = require('../models/stream.model')
const path = require('path')
const fs = require('fs')
const { spawn } = require('child_process')
const { streamQueue } = require('../queues/streamQueue')

// HLS files yahan save honge
const hlsPath = path.join(__dirname, '../../public/hls')
if (!fs.existsSync(hlsPath)) {
    fs.mkdirSync(hlsPath, { recursive: true })
}

// ────────────────────────────────────────────────────────────────────────────
// Helper: Output folder completely saaf karo (recursive)
// Yeh ensure karta hai ki koi bhi purana .ts ya .m3u8 na rahe
// VIDEO LOOP BUG FIX: purane segments naya stream pe serve ho jaate the
// ────────────────────────────────────────────────────────────────────────────
function clearOutputDir(outputDir) {
    try {
        if (fs.existsSync(outputDir)) {
            const files = fs.readdirSync(outputDir)
            for (const file of files) {
                try { fs.unlinkSync(path.join(outputDir, file)) } catch (e) {}
            }
            console.log(`[FFmpeg] Cleared ${files.length} files from output dir`)
        } else {
            fs.mkdirSync(outputDir, { recursive: true })
        }
    } catch (e) {
        console.error('[FFmpeg] Error clearing output dir:', e.message)
    }
}

const FFMPEG_PATH = 'C:/Users/rajbh/ffmpeg-8.1/bin/ffmpeg.exe'

// ── 2 alag Maps — yahi tha asli bug ────────────────────────────────────────────────
//
// activePublishers: OBS/broadcaster ka track (NMS se)
//   → prePublish pe add, donePublish pe delete
//   → Agar key hai → OBS ABHI BHI STREAMING HAI
//
// activeStreams: FFmpeg process ka track
//   → FFmpeg spawn pe add, FFmpeg close pe delete
//
// PEHLE: sirf activeStreams tha → FFmpeg crash aur OBS disconnect mein farak nahi tha
// → FFmpeg crash → ffmpeg.on('close') → ENDLIST + DB 'ended' → BUT OBS CONNECTED!
// → VOD dikhta tha jab stream actually chal rahi thi (0:22/0:26 wala bug)
//
// FIX: ffmpeg.on('close') mein check karo: activePublishers.has(streamKey)?
//   YES → FFmpeg crashed, OBS still connected → RESTART FFmpeg
//   NO  → OBS bhi disconnect hua → normal stream end → ENDLIST + DB update
// ───────────────────────────────────────────────────────────────────────
const activePublishers = new Map()  // streamKey → true (OBS connected hai)
const activeStreams = new Map()      // streamKey → { process, streamId, outputDir }

const MAX_FFMPEG_RESTARTS = 3  // Kitni baar restart karein (infinite loop rokne ke liye)

const config = {
    rtmp: {
        port: 1935,
        chunk_size: 60000,
        gop_cache: true,
        ping: 60,          // 30→60s — FFmpeg ka RTMP connection stable rakho
        ping_timeout: 120  // Timeout bhi badhaya
    },
    http: {
        port: 8000,
        mediaroot: hlsPath,
        allow_origin: '*'
    }
}

const nms = new NodeMediaServer(config)

// ── FFmpeg spawn — separate function taaki restart kar sakein ────────────────
// restartCount: kitni baar pehle restart ho chuka hai (0 = first time)
function spawnFFmpeg(streamKey, capturedStreamId, outputDir, restartCount = 0) {
    console.log(`[FFmpeg] Spawning (restart #${restartCount}) for key: ${streamKey}`)

    // Restart pe folder clear karo — stale/incomplete segments hatao
    if (restartCount > 0) {
        clearOutputDir(outputDir)
    }

    const ffmpeg = spawn(FFMPEG_PATH, [
        // ── INPUT ────────────────────────────────────────────────────────────────
        '-hwaccel', 'auto',   // GPU se decode karo (DXVA2/CUDA) — CPU load kam
        '-i', `rtmp://localhost/live/${streamKey}`,

        // ── VIDEO: NVENC GPU encoding ────────────────────────────────────────────
        // KEY FIX 1: -vsync 1 aur -async 1 → Jab OBS screen static hoti hai (kuch nahi hilta), 
        // OBS frames drop kar deta hai. Us vajah se FFmpeg naye TS segments banana band kar deta tha.
        // Ye flags FFmpeg ko force karte hain ki hamesha frames generate kare chahe input empty ho.
        '-async', '1',
        '-vsync', '1',
        '-r', '30',           // Output 30fps force karo
        
        '-c:v', 'h264_nvenc',
        '-profile:v', 'main', // Main profile — best browser compatibility
        '-preset', 'p2',      // p2 = fast but more stable than p1
        '-tune', 'll',        // ll = low latency (live ke liye)
        '-g', '60',           // Strictly 2 sec keyframe at 30fps
        // KEY FIX 2: -forced-idr 1 → har -g interval pe IDR frame force karo
        //   Normal keyframe → browser skip kar sakta hai
        //   IDR frame → browser guaranteed decodable → HLS seeking sahi kaam kare
        '-forced-idr', '1',
        '-rc', 'vbr',         // Variable bitrate
        '-cq', '28',          // Quality factor
        '-b:v', '2500k',      // Target bitrate 2.5 Mbps
        '-maxrate', '4000k',  // Max bitrate cap
        '-bufsize', '5000k',  // Buffer size

        // ── AUDIO ────────────────────────────────────────────────────────────────
        '-c:a', 'copy',

        // ── HLS OUTPUT ───────────────────────────────────────────────────────────
        '-f', 'hls',
        '-hls_time', '2',             // 2 seconds per segment
        '-hls_list_size', '0',        // VOD SUPPORT: 0 means keep all segments (playlist will grow)
        `${outputDir}/index.m3u8`,

        // ── THUMBNAIL OUTPUT (Har 10 sec mein update) ────────────────────────────
        '-f', 'image2',               // Image format
        '-update', '1',               // Ek hi file ko baar-baar overwrite karo
        '-r', '1/10',                 // Har 10 second mein 1 frame (1 divided by 10)
        `${outputDir}/thumbnail.jpg`
    ], {
        stdio: ['pipe', 'pipe', 'pipe']
    })





    const ffmpegStartTime = Date.now()

    ffmpeg.stderr.on('data', (data) => {
        const log = data.toString().trim()
        // Terminal spam rokne ke liye frame/size updates hide karo
        if (!log.startsWith('frame=') && !log.startsWith('size=')) {
            console.log('[FFmpeg]', log)
        }
    })

    ffmpeg.on('close', async (code) => {
        const aliveFor = Math.round((Date.now() - ffmpegStartTime) / 1000)
        console.log(`[FFmpeg] Closed — code: ${code}, alive: ${aliveFor}s, restart#: ${restartCount}, key: ${streamKey}`)

        // ── CHECK 1: Kya OBS abhi bhi connected hai? ───────────────────────────
        const isOBSConnected = activePublishers.has(streamKey)
        console.log(`[FFmpeg] OBS still connected: ${isOBSConnected}`)

        // ── CHECK 2: Startup crash? (3 seconds se pehle band) ─────────────────
        // 3→5s badhaya: NVENC initialization time lagta hai, pehle 3s mein crash aata tha
        const isStartupCrash = aliveFor < 5

        if (isOBSConnected && !isStartupCrash && restartCount < MAX_FFMPEG_RESTARTS) {
            // ── FFmpeg crashed but OBS stream kar raha hai → RESTART ───────────────
            // YouTube/Twitch approach: auto-retry on transcoder crash
            console.log(`[FFmpeg] CRASHED while OBS connected! Restarting in 2s (attempt ${restartCount + 1}/${MAX_FFMPEG_RESTARTS})`)
            setTimeout(() => {
                // 2s wait ke baad bhi OBS connected hai?
                if (!activePublishers.has(streamKey)) {
                    console.log('[FFmpeg] OBS disconnected during restart delay — skipping')
                    return
                }
                const newFFmpeg = spawnFFmpeg(streamKey, capturedStreamId, outputDir, restartCount + 1)
                const existing = activeStreams.get(streamKey)
                if (existing) {
                    activeStreams.set(streamKey, { ...existing, process: newFFmpeg })
                }
            }, 2000)
            return  // ENDLIST mat likho, DB mat update karo — stream abhi live hai
        }

        if (isOBSConnected && isStartupCrash) {
            // FFmpeg 3s mein crash — startup failure, OBS connected hai
            // donePublish handle karega jab OBS disconnect hoga
            console.warn('[FFmpeg] Startup crash (< 3s) — waiting for OBS to disconnect')
            activeStreams.delete(streamKey)
            return
        }

        if (isOBSConnected && restartCount >= MAX_FFMPEG_RESTARTS) {
            console.error(`[FFmpeg] Max restarts (${MAX_FFMPEG_RESTARTS}) reached — ending stream forcefully`)
        }

        // ── NORMAL END: OBS disconnect hua ya max restarts ──────────────────────
        // STEP 1: DB update PEHLE (frontend polling DB se check karta hai)
        if (capturedStreamId) {
            try {
                await Stream.findByIdAndUpdate(
                    capturedStreamId,
                    { status: 'ended', endedAt: new Date() }
                )
                console.log('[RTMP] Stream ended in DB — id:', capturedStreamId)
                
                // 📨 BULLMQ: Send job to queue
                streamQueue.add('stream.ended', {
                    streamId: capturedStreamId
                })
            } catch (dbErr) {
                console.error('[RTMP] DB update failed:', dbErr.message)
            }
        }

        // STEP 2: ENDLIST BAAD MEIN (DB already 'ended' hai)
        const m3u8Path = path.join(outputDir, 'index.m3u8')
        if (fs.existsSync(m3u8Path)) {
            try {
                const content = fs.readFileSync(m3u8Path, 'utf8')
                if (!content.includes('#EXT-X-ENDLIST')) {
                    fs.appendFileSync(m3u8Path, '\n#EXT-X-ENDLIST\n')
                    console.log('[RTMP] #EXT-X-ENDLIST written')
                }
            } catch (e) {
                console.error('[RTMP] Could not write ENDLIST:', e.message)
            }
        }

        activeStreams.delete(streamKey)
    })

    return ffmpeg
}

// ── OBS stream start kare → prePublish ────────────────────────────────────────────
nms.on('prePublish', async (session) => {
    try {
        console.log('[RTMP] prePublish fired!')
        const streamKey = session.streamPath.split('/')[2]
        console.log('[RTMP] streamKey:', streamKey)

        // OBS connected — track karo (PEHLE karo — FFmpeg spawn se pehle)
        activePublishers.set(streamKey, { sessionId: session.id, streamId: null })

        // Step 1: User verify karo
        const user = await User.findOne({ streamKey })
        if (!user) {
            console.log('[RTMP] Invalid stream key — rejecting')
            activePublishers.delete(streamKey)
            session.close()
            return
        }
        console.log('[RTMP] User found:', user.username)

        // Step 2: DB mein stream live karo
        const updatedStream = await Stream.findOneAndUpdate(
            { streamer: user._id, status: 'scheduled' },
            { status: 'live', startedAt: new Date() },
            { sort: { createdAt: -1 }, new: true }
        )

        if (!updatedStream) {
            console.log('[RTMP] Warning: No scheduled stream found in DB')
        } else {
            console.log('[RTMP] Stream live:', user.username, '| id:', updatedStream._id)
            
            // 📨 BULLMQ: Send job to queue
            streamQueue.add('stream.started', {
                streamId: updatedStream._id.toString(),
                streamerId: user._id.toString(),
                streamerUsername: user.username
            })
        }

        const capturedStreamId = updatedStream?._id?.toString()
        
        // Save streamId in activePublishers so we can look it up later to force disconnect
        const pubData = activePublishers.get(streamKey)
        if (pubData) pubData.streamId = capturedStreamId

        // Step 3: Output folder COMPLETELY saaf karo
        // KEY FIX (VOD): Ab folder ka naam streamKey nahi, unique stream ID hai
        const outputDir = path.join(hlsPath, 'live', capturedStreamId || streamKey)
        clearOutputDir(outputDir)

        // Step 4: FFmpeg spawn karo
        // DELAY: 2s→3s badhaya — NVENC ko initialize hone mein thoda zyada time chahiye
        // Agar 2s mein blank/static screen aata tha → NVENC data milne se pehle connect ho jaata tha
        setTimeout(() => {
            // Safety check: 3s mein OBS disconnect nahi hua?
            if (!activePublishers.has(streamKey)) {
                console.log('[RTMP] OBS disconnected before FFmpeg could start — skipping spawn')
                return
            }
            console.log(`[RTMP] Spawning FFmpeg for ${streamKey} after 3s delay...`)
            const ffmpeg = spawnFFmpeg(streamKey, capturedStreamId, outputDir, 0)

            activeStreams.set(streamKey, {
                process: ffmpeg,
                streamId: capturedStreamId,
                outputDir
            })
        }, 3000)

    } catch (err) {
        console.error('[RTMP] prePublish error:', err.message)
        session.close()
    }
})

// ── OBS band kare → donePublish ────────────────────────────────────────────────
nms.on('donePublish', async (session) => {
    try {
        const streamKey = session.streamPath.split('/')[2]
        console.log('[RTMP] donePublish fired for key:', streamKey)

        // IMPORTANT: PEHLE activePublishers se remove karo
        // Taaki ffmpeg.on('close') ko pata chale ki OBS disconnect hua
        activePublishers.delete(streamKey)

        const streamData = activeStreams.get(streamKey)

        if (streamData?.process) {
            const proc = streamData.process
            try {
                proc.stdin.write('q')
                proc.stdin.end()
                console.log('[FFmpeg] Graceful quit sent')
                // ffmpeg.on('close') fire hoga → wahan DB update + ENDLIST
            } catch (e) {
                // Proc already dead
                console.log('[FFmpeg] Process already dead in donePublish')
                // DB update + ENDLIST manually
                if (streamData.streamId) {
                    try {
                        await Stream.findByIdAndUpdate(
                            streamData.streamId,
                            { status: 'ended', endedAt: new Date() }
                        )
                        console.log('[RTMP] Stream ended in DB (donePublish fallback)')
                    } catch (dbErr) {}
                }
                try {
                    const m3u8Path = path.join(streamData.outputDir, 'index.m3u8')
                    if (fs.existsSync(m3u8Path)) {
                        const content = fs.readFileSync(m3u8Path, 'utf8')
                        if (!content.includes('#EXT-X-ENDLIST')) {
                            fs.appendFileSync(m3u8Path, '\n#EXT-X-ENDLIST\n')
                        }
                    }
                } catch (e) {}
            }

            // Safety: 5s baad force kill (Windows ke liye taskkill zaroori hota hai kabhi kabhi)
            setTimeout(() => {
                try { 
                    if (!proc.killed) {
                        console.log(`[FFmpeg] Force killing zombie process ${proc.pid}...`)
                        const { exec } = require('child_process')
                        exec(`taskkill /pid ${proc.pid} /f /t`, (err) => {
                            if (err) proc.kill('SIGKILL') // Fallback
                        })
                    }
                } catch (e) {}
            }, 5000)
        }

        activeStreams.delete(streamKey)

    } catch (err) {
        console.error('[RTMP] donePublish error:', err.message)
    }
})

// ── EXPORT CUSTOM METHOD TO DROP OBS FROM WEB UI ─────────────────────────────
nms.forceDisconnectOBS = (streamId) => {
    let found = false
    for (const [key, data] of activePublishers.entries()) {
        if (data && data.streamId === streamId?.toString()) {
            found = true
            console.log(`[RTMP] Web UI requested stream end. Force dropping OBS session: ${data.sessionId}`);
            const session = nms.getSession(data.sessionId);
            if (session) {
                session.reject(); // Drops OBS connection, automatically firing donePublish!
                console.log(`[RTMP] OBS session ${data.sessionId} rejected successfully.`)
            } else {
                // Session not found in NMS — OBS might already be disconnected
                console.warn(`[RTMP] Session ${data.sessionId} not found in NMS. OBS may have already disconnected.`)
                // Still clean up our maps
                const streamData = activeStreams.get(key)
                if (streamData?.process && !streamData.process.killed) {
                    try {
                        streamData.process.stdin.write('q')
                        streamData.process.stdin.end()
                    } catch(e) {
                        const { exec } = require('child_process')
                        exec(`taskkill /pid ${streamData.process.pid} /f /t`)
                    }
                }
                activePublishers.delete(key)
                activeStreams.delete(key)
            }
        }
    }
    if (!found) {
        console.warn(`[RTMP] forceDisconnectOBS: No active OBS publisher found for streamId: ${streamId}`)
    }
}

module.exports = nms

