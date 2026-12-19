const User = require('../models/User.model');
const Connection = require('../models/Connection.model');
const Notification = require('../models/Notification.model');

// @desc    Get all students for discover page (with connection status)
// @route   GET /api/users
// @access  Private
const getAllUsers = async (req, res) => {
    try {
        const currentUserId = req.user._id;

        // Fetch only non-sensitive fields except the current user
        const users = await User.find({ _id: { $ne: currentUserId } })
            .select('name anonUsername avatar branch year bio interests isOnline lastSeen isSuspended role');
        
        // Fetch all connections involving the current user
        const connections = await Connection.find({
            $or: [
                { requester: currentUserId },
                { recipient: currentUserId }
            ]
        });

        // Map users and inject connectionStatus + privacy-safe fields relative to current user
        const usersWithStatus = users.map(user => {
            const id = user._id.toString();

            // Find if there's a connection between currentUserId and this user
            const connection = connections.find(c => 
                c.requester.toString() === id || c.recipient.toString() === id
            );

            let connectionStatus = 'not_connected';
            if (connection) {
                if (connection.status === 'connected') {
                    connectionStatus = 'connected';
                } else if (connection.status === 'pending') {
                    connectionStatus = connection.requester.toString() === currentUserId.toString()
                        ? 'pending_sent'
                        : 'pending_received';
                }
            }

            const isConnected = connectionStatus === 'connected';
            const isAdmin = user.role === 'admin';

            // Never expose real identity of unconnected non-admin students, nor email/collegeId/reportCount/blockedUsers
            return {
                _id: id,
                id,
                name: (isConnected || isAdmin) ? user.name : user.anonUsername,
                anonUsername: user.anonUsername || 'Anonymous',
                avatar: (isConnected || isAdmin) ? user.avatar : `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(user.anonUsername || id)}`,
                branch: user.branch || 'Not specified',
                year: user.year || 'Not specified',
                bio: isConnected ? (user.bio || '') : '',
                interests: isConnected ? (user.interests || []) : [],
                isOnline: isConnected ? Boolean(user.isOnline) : false,
                lastSeen: isConnected ? user.lastSeen : null,
                isSuspended: Boolean(user.isSuspended),
                role: user.role,
                connectionStatus
            };
        });

        res.json(usersWithStatus);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error fetching users' });
    }
};

// @desc    Send a connection request
// @route   POST /api/users/connect/:id
// @access  Private
const sendConnectionRequest = async (req, res) => {
    try {
        const requesterId = req.user._id;
        const recipientId = req.params.id;

        if (requesterId.toString() === recipientId) {
            return res.status(400).json({ message: 'Cannot connect with yourself' });
        }

        // Check if connection already exists
        const existingConnection = await Connection.findOne({
            $or: [
                { requester: requesterId, recipient: recipientId },
                { requester: recipientId, recipient: requesterId }
            ]
        });

        if (existingConnection) {
            return res.status(400).json({ message: 'Connection already exists or is pending' });
        }

        // Create new connection
        const newConnection = await Connection.create({
            requester: requesterId,
            recipient: recipientId,
            status: 'pending'
        });

        // Create notification for recipient
        await Notification.create({
            recipient: recipientId,
            sender: requesterId,
            type: 'connection_request',
            message: `${req.user.name} sent you a connection request.`
        });

        res.status(201).json({ message: 'Connection request sent', connection: newConnection });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error sending request' });
    }
};

// @desc    Accept a connection request
// @route   POST /api/users/accept/:id
// @access  Private
const acceptConnectionRequest = async (req, res) => {
    try {
        const recipientId = req.user._id;
        const requesterId = req.params.id; // ID of the user who sent the request

        const connection = await Connection.findOne({
            requester: requesterId,
            recipient: recipientId,
            status: 'pending'
        });

        if (!connection) {
            return res.status(404).json({ message: 'Connection request not found' });
        }

        connection.status = 'connected';
        await connection.save();

        // Notify the requester
        await Notification.create({
            recipient: requesterId,
            sender: recipientId,
            type: 'connection_accepted',
            message: `${req.user.name} accepted your connection request.`
        });

        res.json({ message: 'Connection accepted', connection });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error accepting request' });
    }
};

// @desc    Reject/Cancel a connection request
// @route   POST /api/users/reject/:id
// @access  Private
const rejectConnectionRequest = async (req, res) => {
    try {
        const currentUserId = req.user._id;
        const otherUserId = req.params.id;

        const connection = await Connection.findOneAndDelete({
            $or: [
                { requester: currentUserId, recipient: otherUserId },
                { requester: otherUserId, recipient: currentUserId }
            ]
        });

        if (!connection) {
            return res.status(404).json({ message: 'Connection not found' });
        }

        res.json({ message: 'Connection removed/rejected' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error rejecting request' });
    }
};

// @desc    Get user notifications
// @route   GET /api/users/notifications
// @access  Private
const getNotifications = async (req, res) => {
    try {
        const notifications = await Notification.find({ recipient: req.user._id })
            .sort('-createdAt')
            .limit(20);
        
        // Map _id to id
        const formatted = notifications.map(n => ({
            id: n._id.toString(),
            type: n.type,
            message: n.message,
            read: n.read,
            time: n.createdAt,
            senderId: n.sender ? n.sender.toString() : null
        }));

        res.json(formatted);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error fetching notifications' });
    }
};

// @desc    Block a user
// @route   POST /api/users/:id/block
// @access  Private
const blockUser = async (req, res) => {
    try {
        const userIdToBlock = req.params.id;
        if (req.user._id.toString() === userIdToBlock) {
            return res.status(400).json({ message: 'Cannot block yourself' });
        }

        const user = await User.findById(req.user._id);
        if (!user.blockedUsers.some(id => id.toString() === String(userIdToBlock))) {
            user.blockedUsers.push(userIdToBlock);
            await user.save();
        }

        res.json({ message: 'User blocked successfully', blockedUsers: user.blockedUsers });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error blocking user' });
    }
};

// @desc    Report a user
// @route   POST /api/users/:id/report
// @access  Private
const reportUser = async (req, res) => {
    try {
        const userIdToReport = req.params.id;
        if (req.user._id.toString() === userIdToReport) {
            return res.status(400).json({ message: 'Cannot report yourself' });
        }

        const reportedUser = await User.findById(userIdToReport);
        if (!reportedUser) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (reportedUser.role === 'admin') {
            return res.status(400).json({ message: 'Cannot report an admin account' });
        }

        reportedUser.reportedBy = reportedUser.reportedBy || [];
        if (reportedUser.reportedBy.some(id => id.toString() === req.user._id.toString())) {
            return res.status(400).json({ message: 'You have already reported this user' });
        }

        reportedUser.reportedBy.push(req.user._id);
        reportedUser.reportCount = reportedUser.reportedBy.length;
        
        // Auto-suspend if 5 or more UNIQUE users report this user
        if (reportedUser.reportCount >= 5) {
            reportedUser.isSuspended = true;
        }

        await reportedUser.save();

        res.json({ 
            message: 'User reported successfully',
            reportCount: reportedUser.reportCount,
            isSuspended: reportedUser.isSuspended
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error reporting user' });
    }
};

// @desc    Mark all notifications as read
// @route   PUT /api/users/notifications/read
// @access  Private
const markNotificationsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            { recipient: req.user._id, read: false },
            { $set: { read: true } }
        );
        res.json({ message: 'Notifications marked as read' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error updating notifications' });
    }
};

module.exports = {
    getAllUsers,
    sendConnectionRequest,
    acceptConnectionRequest,
    rejectConnectionRequest,
    getNotifications,
    markNotificationsRead,
    blockUser,
    reportUser
};
