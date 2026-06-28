const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { exec } = require('child_process');
const { readDB, writeDB } = require('./utils/persistence');
const path = require('path');
const webpush = require('web-push'); 
const os = require('os'); 

const app = express();
app.use(cors());
app.use(express.json());

// 2. HABAYNTA KOWSCHAHA VAPID
const publicVapidKey = 'BB-TFpPZRMwi1KwC9kKLRkttGcWUGWmhk0I6jJ6I2yiMfD-KIfHE5vn7tdjBZ39mdJoGL2wrlO2ssiHJQ-Jnr10'; 
const privateVapidKey = 'Fdyv_IMCvrT0PU3o92v5ccIHuJnTBsmFtBiNdsRBSQw'; 

webpush.setVapidDetails(
    'mailto:admin@examsyncpro.com',
    publicVapidKey,
    privateVapidKey
);

let pushSubscriptions = []; 

app.use('/admin', express.static(path.join(__dirname, 'frontend-admin')));
app.use('/hall', express.static(path.join(__dirname, 'frontend-invigilator')));

const examRoutes = require('./routes/examRoutes');
app.use('/api/exams', examRoutes);

app.post('/api/notifications/subscribe', (req, res) => {
    const subscription = req.body;
    if (!pushSubscriptions.some(sub => sub.endpoint === subscription.endpoint)) {
        pushSubscriptions.push(subscription);
    }
    res.status(201).json({ success: true });
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'main.html'));
});

const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

const getLocalIP = () => {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return 'localhost';
};

let db = readDB();
let examState = db.currentExam || {
    status: "READY", name: "", duration: 0, startTime: null, milestones: { fiveMin: false, twentyMin: false, end: false }
};
let publicTunnelURL = null; // Store the public URL when tunnelmole connects
if (!db.schedules) db.schedules = [];
if (db.schedules.length === 0) {
    db.schedules = [
        { id: "1001", name: "Calculus III", date: "2026-06-12", time: "08:00 AM", invigilator: "Ahmed Ali", halls: "Hall A-01 (Block A)", status: "Upcoming" },
        { id: "1002", name: "Intro to AI", date: "2026-06-12", time: "10:30 AM", invigilator: "Fatima Hassan", halls: "Hall A-02 (Block A), Hall B-05 (Block B)", status: "Upcoming" },
        { id: "1003", name: "Database Systems", date: "2026-06-13", time: "09:00 AM", invigilator: "Mohamed Omar", halls: "Lab C-01 (Block C)", status: "Upcoming" }
    ];
}
if (!db.reports) db.reports = [];

const MASTER_HALLS = [
    { id: 'A01', name: 'Hall A-01 (Block A)', block: 'Block A' },
    { id: 'A02', name: 'Hall A-02 (Block A)', block: 'Block A' },
    { id: 'A03', name: 'Hall A-03 (Block A)', block: 'Block A' },
    { id: 'B05', name: 'Hall B-05 (Block B)', block: 'Block B' },
    { id: 'B06', name: 'Hall B-06 (Block B)', block: 'Block B' },
    { id: 'C01', name: 'Lab C-01 (Block C)', block: 'Block C' },
    { id: 'C02', name: 'Lab C-02 (Block C)', block: 'Block C' }
];

let activeNodes = { halls: new Map(), admins: new Set() };

const getRemainingTime = () => {
    if (!examState.startTime || examState.status !== "STARTED") return 0;
    const elapsed = Date.now() - examState.startTime;
    const remaining = (examState.duration * 60 * 1000) - elapsed;
    return Math.max(0, remaining);
};

const getHallsStatus = () => {
    return MASTER_HALLS.map(h => {
        const activeInstance = Array.from(activeNodes.halls.values()).find(active => active.name === h.name);
        return {
            id: h.id, name: h.name, block: h.block,
            status: activeInstance ? "ONLINE" : "OFFLINE",
            attendance: activeInstance ? activeInstance.attendance : 0,
            present: activeInstance ? (activeInstance.present || []) : [],
            totalList: activeInstance ? (activeInstance.totalList || []) : [],
            extra: activeInstance ? (activeInstance.extra || []) : [],
            joinedAt: activeInstance ? activeInstance.joinedAt : null
        };
    });
};

const sendPushNotification = (title, message, targetUrl) => {
    const payload = JSON.stringify({ title, message, url: targetUrl });
    pushSubscriptions.forEach(sub => {
        webpush.sendNotification(sub, payload).catch(err => {
            if (err.statusCode === 410 || err.statusCode === 404) {
                pushSubscriptions = pushSubscriptions.filter(s => s.endpoint !== sub.endpoint);
            }
        });
    });
};

const broadcastPulse = () => {
    const remaining = getRemainingTime();
    const now = new Date();
    const currentIP = getLocalIP();
    const appLink = `http://${currentIP}:${PORT}/hall`;

    const pulseData = {
        serverTime: now.getTime(),
        serverTimeString: now.toLocaleTimeString(),
        examState: {
            ...examState,
            remainingTime: remaining,
            progress: examState.duration > 0 ? ((examState.duration * 60 * 1000 - remaining) / (examState.duration * 60 * 1000) * 100).toFixed(1) : 0
        },
        activeNodesCount: { halls: activeNodes.halls.size, admins: activeNodes.admins.size, totalHalls: MASTER_HALLS.length },
        halls: getHallsStatus()
    };

    io.emit('sync_pulse', pulseData);

    if (examState.status === "STARTED") {
        const elapsed = Date.now() - examState.startTime;

        // 20-minute milestone: no late entry allowed
        if (elapsed >= 20 * 60 * 1000 && !examState.milestones.twentyMin) {
            examState.milestones.twentyMin = true;
            io.emit('exam_status', { 
                status: "NO_ENTRY", 
                message: "🚫 20 minutes have passed. No students are allowed to enter the exam hall.",
                startTime: now.toLocaleTimeString() 
            });
            sendPushNotification(
                "🚫 NO LATE ENTRY!", 
                `20 minutes have passed since exam start. Do NOT allow any students to enter the hall.`, 
                appLink
            );
            updateDB();
        }

        // 5-minute warning
        if (remaining <= 5 * 60 * 1000 && remaining > 0 && !examState.milestones.fiveMin) {
            io.emit('exam_status', { status: "ALERT", message: "⚠️ Only 5 minutes remaining! Prepare to collect papers.", startTime: now.toLocaleTimeString() });
            sendPushNotification("⚠️ 5 MINUTES LEFT!", "Only 5 minutes remaining. Prepare to collect answer sheets.", appLink);
            examState.milestones.fiveMin = true;
            updateDB();
        }

        // Exam ended
        if (remaining <= 0 && !examState.milestones.end) {
            examState.status = "FINISHED";
            examState.milestones.end = true;
            io.emit('exam_status', { status: "FINISHED", message: "🛑 EXAM ENDED! Please collect all answer sheets immediately.", startTime: now.toLocaleTimeString() });
            sendPushNotification("🛑 EXAM HAS ENDED!", "Time is up! Collect all answer papers from students now.", appLink);
            updateDB();
        }
    }
};

const updateDB = () => { db.currentExam = examState; writeDB(db); };
setInterval(broadcastPulse, 1000);

io.on('connection', (socket) => {
    console.log('connected', socket.id);

    socket.on('identify', (data) => {
        // data: { type: 'hall'|'admin'|'supervisor', name }
        socket.data.role = data.type || 'hall';
        socket.data.name = data.name || socket.id;

        if (socket.data.role === 'admin') {
            socket.join('admins');
            activeNodes.admins.add(socket.id);
            console.log('admin joined:', socket.id);
        }
        if (socket.data.role === 'supervisor') {
            socket.join('supervisors');
            console.log('supervisor joined:', socket.id);
        }
        if (socket.data.role === 'hall') {
            const room = `hall:${socket.data.name || socket.id}`;
            socket.join(room);
            socket.data.hallRoom = room;
            
            // Register as active node
            activeNodes.halls.set(socket.id, {
                id: socket.id,
                name: socket.data.name,
                attendance: 0,
                joinedAt: Date.now()
            });
            console.log('hall joined room:', room);
            
            // Notify admins that a new hall is online
            io.to('admins').emit('admin_update', {
                halls: getHallsStatus(),
                activeNodesCount: { halls: activeNodes.halls.size, admins: activeNodes.admins.size, totalHalls: MASTER_HALLS.length }
            });
        }
    });

    socket.on('update_attendance', (data) => {
        if (socket.data.role === 'hall' && activeNodes.halls.has(socket.id)) {
            const hallData = activeNodes.halls.get(socket.id);
            hallData.attendance = data.count || 0;
            hallData.present = data.present || [];
            hallData.totalList = data.totalList || [];
            activeNodes.halls.set(socket.id, hallData);
            
            io.to('admins').emit('admin_update', {
                halls: getHallsStatus(),
                activeNodesCount: { halls: activeNodes.halls.size, admins: activeNodes.admins.size, totalHalls: MASTER_HALLS.length }
            });
        }
    });

    socket.on('submit_report', (p) => {
        const id = 'r-' + Date.now() + '-' + Math.floor(Math.random()*1000);
        const r = {
            id,
            hall: p.hall || socket.data.name || 'UNKNOWN',
            message: p.message || '',
            reporterId: p.reporterId || socket.id,
            status: 'PENDING',
            createdAt: p.createdAt || Date.now()
        };
        reports[id] = r;

        // Ack to reporter (replace temp entry)
        io.to(r.reporterId).emit('report_created', r);

        // Notify admins (only admins room)
        io.to('admins').emit('new_report_for_admins', r);

        console.log('report created', r.id, 'from', r.hall);
    });

    // Admin reply: data = { id, response, adminName }
    socket.on('admin_reply', (data) => {
        const r = reports[data.id];
        if (!r) {
            socket.emit('error', { msg: 'report not found', id: data.id });
            return;
        }
        r.response = data.response;
        r.status = 'RESPONDED';
        r.respondedAt = Date.now();

        const payloadForReporter = {
            id: r.id,
            response: r.response,
            admin: data.adminName || socket.data.name || 'Admin',
            respondedAt: r.respondedAt,
            hall: r.hall,
            message: r.message,
            createdAt: r.createdAt
        };

        // 1) Send reply ONLY to original reporter (hall)
        if (r.reporterId) {
            io.to(r.reporterId).emit('report_response', payloadForReporter);
        }

        // 2) Also notify all supervisors (so they can see admin reply)
        // supervisors get a broadcast event (different name to distinguish)
        io.to('supervisors').emit('report_broadcast', Object.assign({}, payloadForReporter, { visibleTo: 'supervisors' }));

        // 3) Notify admins that reply was sent (admins room)
        io.to('admins').emit('report_replied_admins', { id: r.id, admin: payloadForReporter.admin, respondedAt: r.respondedAt });

        console.log('admin replied', r.id, 'by', payloadForReporter.admin);
    });

    socket.on('start_exam', (data) => {
        examState = { status: "STARTED", name: data.name, duration: data.duration, startTime: Date.now(), milestones: { fiveMin: false, twentyMin: false, end: false } };
        updateDB();
        io.emit('exam_status', { status: "STARTED", name: examState.name, duration: examState.duration, startTime: new Date(examState.startTime).toLocaleTimeString() });
        const currentIP = getLocalIP();
        const appLink = publicTunnelURL || `http://${currentIP}:${PORT}/hall`; 
        sendPushNotification(`🚀 EXAM STARTED!`, `"${data.name}" has officially begun. Duration: ${data.duration} minutes. Good luck!`, appLink);
    });

    socket.on('get_public_url', () => {
        socket.emit('public_url', { url: publicTunnelURL || null });
    });

    socket.on('emergency_broadcast', (data) => { io.emit('emergency_message', { message: data.message }); });

    socket.on('reset_exam', () => {
        examState = { status: "READY", name: "", duration: 0, startTime: null, milestones: { fiveMin: false, twentyMin: false, end: false } };
        updateDB();
        io.emit('exam_reset');
    });

    socket.on('add_schedule', (schedule) => {
        schedule.id = Date.now().toString();
        db.schedules.push(schedule);
        updateDB();
        io.emit('all_schedules', db.schedules);
        socket.emit('schedule_added');
    });

    socket.on('get_schedules', () => {
        socket.emit('all_schedules', db.schedules);
    });

    socket.on('delete_schedule', (id) => {
        db.schedules = db.schedules.filter(s => s.id !== id);
        updateDB();
        io.emit('all_schedules', db.schedules);
    });

    socket.on('get_my_assignments', (user) => {
        const myAssignments = db.schedules.filter(s => s.invigilator === user);
        socket.emit('my_assignments', myAssignments);
    });

    socket.on('report_problem', (data) => {
        const report = {
            id: Date.now().toString(),
            type: 'problem',
            hall: data.hall,
            issueType: data.issueType || 'General',
            message: data.message,
            time: new Date().toLocaleTimeString(),
            status: 'Pending'
        };
        db.reports.push(report);
        updateDB();
        io.emit('new_report', report);
    });

    socket.on('report_extra_student', (data) => {
        const report = {
            id: Date.now().toString(),
            type: 'extra_student',
            hall: data.hall,
            name: data.name,
            rollNo: data.rollNo,
            reason: data.reason,
            time: new Date().toLocaleTimeString(),
            status: 'Pending'
        };
        db.reports.push(report);
        updateDB();
        
        // Also add the extra student to the hall's active node state
        if (socket.data.role === 'hall' && activeNodes.halls.has(socket.id)) {
            const hallData = activeNodes.halls.get(socket.id);
            if (!hallData.extra) hallData.extra = [];
            hallData.extra.push(data.name);
            activeNodes.halls.set(socket.id, hallData);
            
            io.to('admins').emit('admin_update', {
                halls: getHallsStatus(),
                activeNodesCount: { halls: activeNodes.halls.size, admins: activeNodes.admins.size, totalHalls: MASTER_HALLS.length }
            });
        }
        
        io.emit('new_report', report);
    });

    socket.on('get_reports', () => {
        socket.emit('all_reports', db.reports);
    });

    socket.on('reply_report', (data) => {
        const report = db.reports.find(r => r.id === data.reportId);
        if (report) {
            report.status = 'Resolved';
            report.reply = data.replyMessage;
            updateDB();
            io.to(`hall:${data.hall}`).emit('admin_reply', { hall: data.hall, reply: data.replyMessage, reportId: data.reportId, issueType: report.issueType || report.type });
            io.emit('all_reports', db.reports);
        }
    });

    socket.on('disconnect', () => {
        if (activeNodes.halls.has(socket.id)) { activeNodes.halls.delete(socket.id); io.emit('admin_update', { halls: getHallsStatus() }); }
        activeNodes.admins.delete(socket.id);
    });
});

const PORT = process.env.PORT || 3000;

// FUNSHINKA SI OTOMAATIG AH U FURAYA CHROME
const openChrome = () => {
    const url = `http://localhost:${PORT}/`;
    // Amarkan wuxuu u gaar yahay mashiinka Mac-gaaga si uu Chrome u furo
    exec(`open -a "Google Chrome" "${url}"`, (err) => {
        if (err) console.log("⚠️ Chrome si otomaatig ah uma furmin, laakiin link-gu waa diyaar.");
    });
};

const startServer = () => {
    server.listen(PORT, '0.0.0.0', () => {
        console.log(`\n🚀 ===============================================`);
        console.log(`   CENTRAL CLOUD SERVER RUNNING ON PORT: ${PORT}`);
        console.log(`   LOCAL NETWORK URL: http://${getLocalIP()}:${PORT}`);
        console.log(`================================================= 🚀\n`);
        
        // Markay bishaaradu cagaar noqoto, Chrome-ka fur
        openChrome();

        // Fur link public ah si otomaatig ah adoo isticmaalaya tunnelmole
        console.log(`   🌍 Abuuraya link-ga public-ga ah (fadlan sug 10-20 seconds)...`);
        const tunnelProcess = exec(`npx -y tunnelmole ${PORT}`);
        let urlCaptured = false;
        tunnelProcess.stdout.on('data', (data) => {
            const lines = data.toString().split('\n');
            lines.forEach(line => {
                if ((line.includes('https://') || line.includes('http://')) && line.includes('tunnelmole') && !urlCaptured) {
                    const urlMatch = line.match(/(https?:\/\/[a-zA-Z0-9\-\.]+\.tunnelmole\.net[^\s]*)/i)
                                  || line.match(/(https?:\/\/[^\s]+)/i);
                    if (urlMatch) {
                        publicTunnelURL = urlMatch[1].trim();
                        urlCaptured = true;
                        console.log(`\n   ✅ PUBLIC URL IS READY!`);
                        console.log(`   🌐 SUPERVISORS LINK: ${publicTunnelURL}/hall`);
                        console.log(`   📋 Share this link with supervisors (works from any device/network)\n`);
                        // Broadcast the public URL to all connected admins
                        io.to('admins').emit('public_url', { url: publicTunnelURL + '/hall' });
                    }
                }
            });
        });
        tunnelProcess.stderr.on('data', (data) => {
            const text = data.toString();
            // Tunnelmole sometimes outputs the URL to stderr
            if (!urlCaptured && text.includes('http')) {
                const urlMatch = text.match(/(https?:\/\/[a-zA-Z0-9\-\.]+\.tunnelmole\.net[^\s]*)/i)
                              || text.match(/(https?:\/\/[^\s]+)/i);
                if (urlMatch) {
                    publicTunnelURL = urlMatch[1].trim();
                    urlCaptured = true;
                    console.log(`\n   ✅ PUBLIC URL IS READY!`);
                    console.log(`   🌐 SUPERVISORS LINK: ${publicTunnelURL}/hall`);
                    io.to('admins').emit('public_url', { url: publicTunnelURL + '/hall' });
                }
            } else if (text.toLowerCase().includes('error')) {
                console.error(`   ⚠️ Khalad tunnelmole: ${text}`);
            }
        });
        tunnelProcess.on('close', (code) => {
            if (code !== 0 && code !== null) {
                console.log(`   ⚠️ Tunnelmole stopped (code ${code}). Link may no longer be available.`);
                publicTunnelURL = null;
            }
        });
    });
};

server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
        console.log(`⚠️ Port ${PORT} waa mashquul. Iskiis ayaa loo xallinayaa hadda...`);
        exec(`kill -9 $(lsof -t -i:${PORT})`, (err) => {
            if (!err) {
                console.log(`✅ Port-gii hore waa la xiray. Dib ayaa loo kicinayaa server-ka...`);
                setTimeout(() => startServer(), 1000);
            }
        });
    }
});

startServer();