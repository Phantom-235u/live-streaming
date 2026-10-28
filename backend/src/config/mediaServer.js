const NodeMediaServer = require('node-media-server')
const User = require('../models/user.model')
const Stream = require('../models/stream.model')
const path = require('path')
const fs = require('fs')
const { spawn } = require('child_process')
const { streamQueue } = require('../queues/streamQueue')
const { sendLiveStreamNotification } = require('../utils/notificationService')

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
                const fullPath = path.join(outputDir, file)
                try {
                    if (fs.lstatSync(fullPath).isDirectory()) {
                        fs.rmSync(fullPath, { recursive: true, force: true })
                    } else {
                        fs.unlinkSync(fullPath)
                    }
                } catch (e) {}
            }
            console.log(`[FFmpeg] Cleared files and subdirs from output dir`)
        } else {
            fs.mkdirSync(outputDir, { recursive: true })
        }
    } catch (e) {
        console.error('[FFmpeg] Error clearing output dir:', e.message)
    }
}

// ────────────────────────────────────────────────────────────────────────────
// Helper: Stream khatam hone par sabhi variant playlists (0, 1, 2) mein ENDLIST likho
// Multi-bitrate HLS specification: Media playlists mein #EXT-X-ENDLIST hona zaroori hai
// taaki VOD player ko pata chale stream end ho gayi hai aur video loop na kare.
// ────────────────────────────────────────────────────────────────────────────
function writeEndlistToPlaylists(outputDir) {
    if (!outputDir || !fs.existsSync(outputDir)) return

    let written = false
    // 1. Variant playlists (0, 1, 2)
    const renditions = ['0', '1', '2']
    for (const r of renditions) {
        const vPath = path.join(outputDir, r, 'index.m3u8')
        if (fs.existsSync(vPath)) {
            try {
                const content = fs.readFileSync(vPath, 'utf8')
                if (!content.includes('#EXT-X-ENDLIST')) {
                    fs.appendFileSync(vPath, '\n#EXT-X-ENDLIST\n')
                    written = true
                }
            } catch (err) {
                console.error(`[RTMP] Error writing ENDLIST to variant ${r}:`, err.message)
            }
        }
    }

    // 2. Single root index.m3u8 check (agar single-bitrate fallback ho)
    const rootPath = path.join(outputDir, 'index.m3u8')
    if (fs.existsSync(rootPath)) {
        try {
            const content = fs.readFileSync(rootPath, 'utf8')
            if (!content.includes('#EXT-X-STREAM-INF') && !content.includes('#EXT-X-ENDLIST')) {
                fs.appendFileSync(rootPath, '\n#EXT-X-ENDLIST\n')
                written = true
            }
        } catch (err) {}
    }

    if (written) {
        console.log('[RTMP] #EXT-X-ENDLIST written to HLS playlists')
    }
}

const FFMPEG_PATH = process.env.FFMPEG_PATH || 'ffmpeg'

// GPU (h264_nvenc) vs CPU (libx264) encoder selection
// Set USE_CPU_ENCODER=true in docker-compose.yml or when running without NVIDIA GPU
const USE_CPU = process.env.USE_CPU_ENCODER === 'true'
console.log(`[FFmpeg] Encoder mode: ${USE_CPU ? 'CPU (libx264)' : 'GPU (h264_nvenc)'}`)

// Returns the right set of video codec flags per rendition
function videoCodecFlags(renditionIndex, bitrate, maxrate, bufsize, cq) {
    if (USE_CPU) {
        // libx264 CPU flags — works everywhere (Docker, Render, bare metal without GPU)
        return [
            `-c:v:${renditionIndex}`, 'libx264',
            `-profile:v:${renditionIndex}`, 'main',
            `-preset:v:${renditionIndex}`, 'veryfast',   // veryfast = good speed/quality balance
            `-tune:v:${renditionIndex}`, 'zerolatency',
            `-crf:v:${renditionIndex}`, String(cq),       // CRF ≈ CQ for libx264
            `-b:v:${renditionIndex}`, bitrate,
            `-maxrate:v:${renditionIndex}`, maxrate,
            `-bufsize:v:${renditionIndex}`, bufsize,
        ]
    } else {
        // h264_nvenc GPU flags — requires NVIDIA GPU on host
        return [
            `-c:v:${renditionIndex}`, 'h264_nvenc',
            `-profile:v:${renditionIndex}`, 'main',
            `-preset:v:${renditionIndex}`, 'p2',
            `-tune:v:${renditionIndex}`, 'll',
            `-rc:v:${renditionIndex}`, 'vbr',
            `-cq:v:${renditionIndex}`, String(cq),
            `-b:v:${renditionIndex}`, bitrate,
            `-maxrate:v:${renditionIndex}`, maxrate,
            `-bufsize:v:${renditionIndex}`, bufsize,
        ]
    }
}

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

    // CRITICAL for Windows: Create rendition directories (0, 1, 2) before spawning FFmpeg
    // Windows pe FFmpeg subdirectories auto-create nahi karta, crash ho jata hai
    ['0', '1', '2'].forEach(dir => {
        const rDir = path.join(outputDir, dir)
        if (!fs.existsSync(rDir)) {
            fs.mkdirSync(rDir, { recursive: true })
        }
    })

    const ffmpeg = spawn(FFMPEG_PATH, [
        // ── INPUT ────────────────────────────────────────────────────────────────
        // hwaccel only works when GPU is available; ignored silently on CPU mode
        ...(USE_CPU ? [] : ['-hwaccel', 'auto']),
        '-i', `rtmp://localhost/live/${streamKey}`,

        // ── FILTER COMPLEX: 3 Renditions (1080p, 720p, 480p) + Thumbnail ─────────
        // [v0]       -> 1080p source passthrough
        // [v1]       -> 1280x720 video rendition
        // [v1_thumb] -> 1280x720 dedicated frame for thumbnail generator
        // [v2]       -> 854x480 video rendition
        '-filter_complex',
        '[0:v]split=3[v0_in][v1_in][v2_in];[v0_in]scale=w=1920:h=1080[v0];[v1_in]scale=w=1280:h=720,split=2[v1][v1_thumb];[v2_in]scale=w=854:h=480[v2]',

        // ── COMMON ENCODING FLAGS ────────────────────────────────────────────────
        '-async', '1',
        '-vsync', '1',
        '-r', '30',           // Output 30fps force karo
        '-g', '60',           // Strictly 2 sec keyframe at 30fps
        '-forced-idr', '1',   // Har 2s pe IDR frame force karo — instant HLS seeking

        // ── STREAM MAPPING ───────────────────────────────────────────────────────
        // Rendition 0: 1080p Video + Audio
        '-map', '[v0]',
        '-map', '0:a?',
        // Rendition 1: 720p Video + Audio
        '-map', '[v1]',
        '-map', '0:a?',
        // Rendition 2: 480p Video + Audio
        '-map', '[v2]',
        '-map', '0:a?',

        // ── VIDEO CODEC & BITRATES (auto-selected based on USE_CPU_ENCODER) ───────
        // Rendition 0: 1080p Source High (~3000 kbps)
        ...videoCodecFlags(0, '3000k', '3500k', '5000k', 26),

        // Rendition 1: 720p Medium (~1600 kbps)
        ...videoCodecFlags(1, '1600k', '2000k', '3000k', 28),

        // Rendition 2: 480p Low (~700 kbps)
        ...videoCodecFlags(2, '700k', '900k', '1500k', 30),

        // ── AUDIO CODEC ──────────────────────────────────────────────────────────
        '-c:a', 'aac',
        '-b:a', '128k',
        '-ar', '44100',

        // ── MULTI-BITRATE HLS OUTPUT ─────────────────────────────────────────────
        '-f', 'hls',
        '-hls_time', '2',             // 2 seconds per segment
        '-hls_list_size', '0',        // VOD support: keep all segments in playlist
        '-master_pl_name', 'index.m3u8',
        '-var_stream_map', 'v:0,a:0 v:1,a:1 v:2,a:2',
        '-hls_segment_filename', `${outputDir}/%v/segment%d.ts`,
        `${outputDir}/%v/index.m3u8`,

        // ── THUMBNAIL OUTPUT (Har 10 sec mein update) ────────────────────────────
        '-map', '[v1_thumb]',
        '-f', 'image2',               // Image format
        '-update', '1',               // Ek hi file ko baar-baar overwrite karo
        '-r', '1/10',                 // Har 10 second mein 1 frame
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
        writeEndlistToPlaylists(outputDir)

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
        let newlyStarted = false
        let updatedStream = await Stream.findOneAndUpdate(
            { streamer: user._id, status: 'scheduled' },
            { status: 'live', startedAt: new Date() },
            { sort: { createdAt: -1 }, new: true }
        )

        if (updatedStream) {
            newlyStarted = true
        } else {
            // Check if there is ALREADY an active 'live' stream for this streamer (e.g. started via in-browser studio)
            updatedStream = await Stream.findOne({
                streamer: user._id,
                status: 'live'
            }).sort({ createdAt: -1 })

            if (updatedStream) {
                console.log('[RTMP] Attached to existing live stream record:', updatedStream.title, '| id:', updatedStream._id)
            }
        }

        if (!updatedStream) {
            console.log('[RTMP] No scheduled or live stream found — creating new live stream record')
            updatedStream = await Stream.create({
                title: `${user.name || user.username}'s Live Stream`,
                streamer: user._id,
                category: 'Just Chatting',
                status: 'live',
                startedAt: new Date()
            })
            newlyStarted = true
        }

        console.log('[RTMP] Stream live:', user.username, '| id:', updatedStream._id)
            
        // Only enqueue BullMQ and notify followers once per stream start
        if (newlyStarted) {
            // 📨 BULLMQ: Send job to queue
            streamQueue.add('stream.started', {
                streamId: updatedStream._id.toString(),
                streamerId: user._id.toString(),
                streamerUsername: user.username
            })

            // 🔔 Real-time Live Notifications to all followers
            sendLiveStreamNotification({
                streamerId: user._id,
                streamId: updatedStream._id,
                streamTitle: updatedStream.title,
                category: updatedStream.category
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
                writeEndlistToPlaylists(streamData.outputDir)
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

