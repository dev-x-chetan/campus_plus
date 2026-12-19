require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const connectDB = require('./config/db');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const Message = require('./models/Message.model');
const User = require('./models/User.model');
const PrivateMessage = require('./models/PrivateMessage.model');
const GroupChat = require('./models/GroupChat.model');
const GroupMessage = require('./models/GroupMessage.model');

// Connect to Database
connectDB();

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(o => o.trim())
    .filter(Boolean);

const isOriginAllowed = (origin) => {
    // Allow non-browser / same-origin requests
    if (!origin) return true;
    if (allowedOrigins.includes(origin)) return true;
    // Standard local dev & project deployments
    if (
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        origin === 'https://login-page-team-bulilder.vercel.app' ||
        origin === 'https://chetandubliya197-creator.github.io'
    ) {
        return true;
    }
    return false;
};

const corsOptions = {
    origin: function (origin, callback) {
        if (isOriginAllowed(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true
};

const server = http.createServer(app);
const io = new Server(server, {
    cors: corsOptions
});

// CORS first — always before security middleware
app.use(cors(corsOptions));

// Helmet — secure HTTP headers, CSP disabled so frontend APIs work normally
app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
    crossOriginOpenerPolicy: false,
}));

// Body parser MUST run before request body sanitization
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Manual NoSQL Sanitizer — strips $ and . from request body keys
const sanitizeBody = (obj) => {
    if (obj && typeof obj === 'object') {
        Object.keys(obj).forEach(key => {
            if (key.startsWith('$') || key.includes('.')) {
                delete obj[key];
            } else {
                sanitizeBody(obj[key]);
            }
        });
    }
};
app.use((req, res, next) => {
    if (req.body) sanitizeBody(req.body);
    next();
});

// Bounded rate limiter using express-rate-limit (safe behind proxy)
const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many attempts, please try again later.' }
});

// Serve static files (admin avatar, etc.)
app.use('/public', express.static('public'));

// Basic route
app.get('/', (req, res) => {
    res.send('CampusPulse API is running...');
});

// Keep-alive ping endpoint (used by UptimeRobot to prevent Render cold starts)
app.get('/ping', (req, res) => {
    res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

// API Routes
app.use('/api/auth', authRateLimit, require('./routes/auth.routes'));
app.use('/api/users', require('./routes/user.routes'));
app.use('/api/chat', require('./routes/chat.routes'));
app.use('/api/private-chat', require('./routes/privateChat.routes'));
app.use('/api/groups', require('./routes/group.routes'));
app.use('/api/societies', require('./routes/society.routes'));
app.use('/api/posts', require('./routes/post.routes'));
app.use('/api/admin', require('./routes/admin.routes'));
app.use('/api/upload', require('./routes/upload.routes'));

// Keep track of connected users { userId: Set<socketId> } (multi-tab safe)
const onlineUsers = new Map();

const emitToUser = (userId, event, payload) => {
    const sockets = onlineUsers.get(String(userId));
    if (!sockets) return;
    sockets.forEach(socketId => {
        io.to(socketId).emit(event, payload);
    });
};

// Socket Auth Middleware
io.use(async (socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) return next(new Error('Authentication error'));

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findById(decoded.id).select('_id isSuspended role');
        if (!user || user.isSuspended) {
            return next(new Error('Authentication error'));
        }
        socket.userId = user._id.toString();
        socket.userRole = user.role;
        next();
    } catch (err) {
        return next(new Error('Authentication error'));
    }
});

io.on('connection', async (socket) => {
    console.log(`User connected: ${socket.id} (User: ${socket.userId})`);
    
    // Add socket to user's Set (supports multiple open tabs)
    const userSockets = onlineUsers.get(socket.userId) || new Set();
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);
    onlineUsers.set(socket.userId, userSockets);
    
    // Update user status in DB only when transitioning online
    if (wasOffline) {
        await User.findByIdAndUpdate(socket.userId, { isOnline: true });
        io.emit('user_status_change', { userId: socket.userId, isOnline: true });
    }
    io.emit('online_users_update', onlineUsers.size); // Broadcast unique online user count

    // Join Global Chat Room
    socket.join('global_chat');

    // Automatically join all groups this user is a member of
    try {
        const myGroups = await GroupChat.find({ members: socket.userId }).select('_id');
        myGroups.forEach(g => socket.join(`group_${g._id.toString()}`));
    } catch (err) {
        console.error('Error auto-joining group rooms:', err);
    }

    // Join Group Room (authorized: must be a group member)
    socket.on('join_group_room', async (groupId) => {
        try {
            if (!groupId) return;
            const group = await GroupChat.findById(groupId).select('members');
            if (!group || !group.members.some(m => m.toString() === socket.userId)) {
                return;
            }
            socket.join(`group_${groupId}`);
        } catch (error) {
            console.error('Socket join_group_room error:', error);
        }
    });

    socket.on('send_group_message', async (data) => {
        try {
            const { groupId, text, attachment = null, replyToId = null } = data || {};
            if (!groupId || (!text?.trim() && !attachment)) return;

            const group = await GroupChat.findById(groupId).select('members');
            if (!group || !group.members.some(m => m.toString() === socket.userId)) {
                return;
            }

            const msg = await GroupMessage.create({
                groupId,
                senderId: socket.userId,
                text: text ? text.trim() : '',
                attachment,
                replyToId,
                readBy: [socket.userId]
            });
            await msg.populate('senderId', 'name anonUsername avatar');
            
            const formattedMsg = {
                id: msg._id.toString(),
                groupId: msg.groupId.toString(),
                senderId: msg.senderId ? msg.senderId._id.toString() : socket.userId,
                senderInfo: msg.senderId || { name: 'Deleted User', anonUsername: 'deleted', avatar: '' },
                text: msg.text,
                attachment: msg.attachment || null,
                replyToId: msg.replyToId ? msg.replyToId.toString() : null,
                isEdited: msg.isEdited || false,
                timestamp: new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };

            io.to(`group_${groupId}`).emit('receive_group_message', formattedMsg);
        } catch (error) {
            console.error('Socket group msg error:', error);
        }
    });

    socket.on('edit_group_message', async (data) => {
        try {
            const { messageId, newText } = data || {};
            if (!messageId || !newText?.trim()) return;
            const msg = await GroupMessage.findOne({ _id: messageId, senderId: socket.userId });
            if (msg) {
                msg.text = newText.trim();
                msg.isEdited = true;
                await msg.save();
                io.to(`group_${msg.groupId.toString()}`).emit('update_group_message', {
                    messageId: msg._id.toString(),
                    groupId: msg.groupId.toString(),
                    newText: msg.text,
                    isEdited: true
                });
            }
        } catch (error) {
            console.error('Socket edit group error:', error);
        }
    });

    socket.on('delete_group_message', async (messageId) => {
        try {
            if (!messageId) return;
            const msg = await GroupMessage.findOneAndDelete({ _id: messageId, senderId: socket.userId });
            if (msg) {
                io.to(`group_${msg.groupId.toString()}`).emit('group_message_deleted', {
                    messageId: msg._id.toString(),
                    groupId: msg.groupId.toString()
                });
            }
        } catch (error) {
            console.error('Socket delete group error:', error);
        }
    });

    socket.on('send_global_message', async (data) => {
        try {
            // Save to DB
            const newMsg = await Message.create({
                senderId: socket.userId,
                text: data.text,
                attachment: data.attachment,
                replyToId: data.replyToId
            });

            // Populate sender info before broadcasting
            await newMsg.populate('senderId', 'name anonUsername avatar isOnline');

            const formattedMsg = {
                id: newMsg._id.toString(),
                senderId: newMsg.senderId._id.toString(),
                senderInfo: newMsg.senderId,
                text: newMsg.text,
                attachment: newMsg.attachment,
                replyToId: newMsg.replyToId ? newMsg.replyToId.toString() : null,
                isEdited: newMsg.isEdited,
                timestamp: new Date(newMsg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                reactions: []
            };

            // Broadcast to everyone in global room
            io.to('global_chat').emit('receive_global_message', formattedMsg);
        } catch (error) {
            console.error('Socket error saving message:', error);
        }
    });

    socket.on('edit_global_message', async (data) => {
        try {
            const { messageId, newText } = data;
            const msg = await Message.findOne({ _id: messageId, senderId: socket.userId });
            if (msg) {
                msg.text = newText;
                msg.isEdited = true;
                await msg.save();
                io.to('global_chat').emit('update_global_message', { messageId, newText, isEdited: true });
            }
        } catch (error) {
            console.error('Socket edit error:', error);
        }
    });

    socket.on('delete_global_message', async (messageId) => {
        try {
            const user = await User.findById(socket.userId);
            if (!user) return;
            
            const query = user.role === 'admin' ? { _id: messageId } : { _id: messageId, senderId: socket.userId };
            const msg = await Message.findOneAndDelete(query);
            
            if (msg) {
                io.to('global_chat').emit('message_deleted', messageId);
            }
        } catch (error) {
            console.error('Socket delete error:', error);
        }
    });

    socket.on('react_global_message', async ({ messageId, emoji }) => {
        try {
            const msg = await Message.findById(messageId);
            if (msg) {
                const existingReaction = msg.reactions.find(r => r.userId.toString() === socket.userId);
                if (existingReaction) {
                    existingReaction.emoji = emoji;
                } else {
                    msg.reactions.push({ emoji, userId: socket.userId });
                }
                await msg.save();
                io.to('global_chat').emit('update_reactions', { messageId, reactions: msg.reactions });
            }
        } catch (error) {
            console.error('Socket react error:', error);
        }
    });

    // ==========================================
    // PRIVATE MESSAGING SOCKET EVENTS
    // ==========================================

    socket.on('send_private_message', async (data) => {
        try {
            const { receiverId, text, attachment = null, replyToId = null } = data || {};
            if (!receiverId || (!text?.trim() && !attachment)) return;
            
            // Check block status in BOTH directions
            const [sender, receiver] = await Promise.all([
                User.findById(socket.userId).select('blockedUsers'),
                User.findById(receiverId).select('blockedUsers settings')
            ]);
            if (!receiver) return;
            const receiverBlockedSender = receiver.blockedUsers?.some(id => id.toString() === socket.userId);
            const senderBlockedReceiver = sender?.blockedUsers?.some(id => id.toString() === String(receiverId));
            if (receiverBlockedSender || senderBlockedReceiver) {
                return;
            }

            const msg = await PrivateMessage.create({
                senderId: socket.userId,
                receiverId,
                text: text || '',
                attachment,
                replyToId
            });

            const formattedMsg = {
                id: msg._id.toString(),
                senderId: msg.senderId.toString(),
                receiverId: msg.receiverId.toString(), // IMPORTANT: always include for E2EE key
                conversationId: msg.senderId.toString(), // from receiver's perspective
                text: msg.text,
                attachment: msg.attachment || null,
                replyToId: msg.replyToId ? msg.replyToId.toString() : null,
                isEdited: msg.isEdited,
                read: msg.read,
                timestamp: new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            };

            // Send to all active tabs of receiver
            emitToUser(receiverId, 'receive_private_message', formattedMsg);

            // Send back to all active tabs of sender
            const senderFormattedMsg = { ...formattedMsg, conversationId: String(receiverId) };
            emitToUser(socket.userId, 'receive_private_message', senderFormattedMsg);

        } catch (error) {
            console.error('Socket private msg error:', error);
        }
    });

    socket.on('edit_private_message', async (data) => {
        try {
            const { messageId, newText } = data || {};
            if (!messageId || typeof newText !== 'string') return;
            const msg = await PrivateMessage.findOneAndUpdate(
                { _id: messageId, senderId: socket.userId },
                { text: newText, isEdited: true },
                { new: true }
            );

            if (msg) {
                const updatePayload = {
                    messageId: msg._id.toString(),
                    newText,
                    isEdited: true,
                    senderId: msg.senderId.toString(),
                    conversationId: msg.receiverId.toString()
                };
                
                emitToUser(msg.senderId, 'update_private_message', updatePayload);
                emitToUser(msg.receiverId, 'update_private_message', {
                    ...updatePayload,
                    conversationId: msg.senderId.toString()
                });
            }
        } catch (error) {
            console.error('Socket edit private error:', error);
        }
    });

    socket.on('delete_private_message', async (messageId) => {
        try {
            if (!messageId) return;
            const msg = await PrivateMessage.findOneAndDelete({ _id: messageId, senderId: socket.userId });
            if (msg) {
                emitToUser(msg.senderId, 'private_message_deleted', msg._id.toString());
                emitToUser(msg.receiverId, 'private_message_deleted', msg._id.toString());
            }
        } catch (error) {
            console.error('Socket delete private error:', error);
        }
    });

    socket.on('mark_private_read', async (senderIdToMarkRead) => {
        try {
            if (!senderIdToMarkRead) return;
            await PrivateMessage.updateMany(
                { senderId: senderIdToMarkRead, receiverId: socket.userId, read: false },
                { $set: { read: true } }
            );
            
            emitToUser(senderIdToMarkRead, 'private_messages_read', socket.userId);
        } catch (error) {
            console.error('Socket read private error:', error);
        }
    });

    socket.on('disconnect', async () => {
        console.log(`User disconnected: ${socket.id}`);
        const sockets = onlineUsers.get(socket.userId);
        if (sockets) {
            sockets.delete(socket.id);
            if (sockets.size === 0) {
                onlineUsers.delete(socket.userId);
                await User.findByIdAndUpdate(socket.userId, { isOnline: false, lastSeen: Date.now() });
                io.emit('user_status_change', { userId: socket.userId, isOnline: false });
            }
        }
        io.emit('online_users_update', onlineUsers.size);
    });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
