const GroupChat = require('../models/GroupChat.model');
const GroupMessage = require('../models/GroupMessage.model');
const User = require('../models/User.model');

exports.createGroup = async (req, res) => {
    try {
        const { name, members } = req.body;
        
        if (!name || !members || !Array.isArray(members) || members.length === 0) {
            return res.status(400).json({ message: 'Name and members are required' });
        }

        // Validate members are real users & deduplicate
        const uniqueIds = [...new Set(members.map(m => String(m)))];
        const validUsers = await User.find({ _id: { $in: uniqueIds } }).select('_id');
        const validMemberIds = validUsers.map(u => u._id.toString());
        const groupMembers = [...new Set([...validMemberIds, req.user._id.toString()])];

        if (groupMembers.length < 2) {
            return res.status(400).json({ message: 'Please select at least one valid member' });
        }

        const newGroup = await GroupChat.create({
            name: name.trim(),
            createdBy: req.user._id,
            admins: [req.user._id],
            members: groupMembers
        });

        res.status(201).json(newGroup);
    } catch (error) {
        console.error('Create group error:', error);
        res.status(500).json({ message: 'Error creating group' });
    }
};

exports.getGroups = async (req, res) => {
    try {
        const groups = await GroupChat.find({
            members: req.user._id
        }).sort({ updatedAt: -1 });

        res.status(200).json(groups);
    } catch (error) {
        console.error('Fetch groups error:', error);
        res.status(500).json({ message: 'Error fetching groups' });
    }
};

exports.getGroupMessages = async (req, res) => {
    try {
        const { groupId } = req.params;
        
        const group = await GroupChat.findById(groupId);
        if (!group) {
            return res.status(404).json({ message: 'Group not found' });
        }

        if (!group.members.some(m => m.toString() === req.user._id.toString())) {
            return res.status(403).json({ message: 'Not a member of this group' });
        }

        const messages = await GroupMessage.find({ groupId })
            .sort({ createdAt: 1 })
            .limit(100)
            .populate('senderId', 'name anonUsername avatar')
            .lean();

        const formatted = messages.map(msg => ({
            id: msg._id.toString(),
            groupId: msg.groupId.toString(),
            senderId: msg.senderId ? msg.senderId._id.toString() : null,
            senderInfo: msg.senderId || { name: 'Deleted User', anonUsername: 'deleted', avatar: '' },
            text: msg.text || '',
            attachment: msg.attachment || null,
            replyToId: msg.replyToId ? msg.replyToId.toString() : null,
            isEdited: Boolean(msg.isEdited),
            timestamp: new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }));

        res.status(200).json(formatted);
    } catch (error) {
        console.error('Fetch group messages error:', error);
        res.status(500).json({ message: 'Error fetching group messages' });
    }
};

exports.leaveGroup = async (req, res) => {
    try {
        const { groupId } = req.params;
        const group = await GroupChat.findById(groupId);
        
        if (!group) return res.status(404).json({ message: 'Group not found' });
        if (!group.members.some(m => m.toString() === req.user._id.toString())) {
            return res.status(403).json({ message: 'You are not a member of this group' });
        }
        
        // Remove user from both members and admins
        group.members = group.members.filter(m => m.toString() !== req.user._id.toString());
        group.admins = group.admins.filter(a => a.toString() !== req.user._id.toString());
        
        if (group.members.length === 0) {
            // Delete group if no members left
            await GroupChat.findByIdAndDelete(groupId);
            await GroupMessage.deleteMany({ groupId });
            return res.status(200).json({ message: 'Group deleted as it has no members left', deleted: true });
        }

        // Reassign admin if no admins remain
        if (group.admins.length === 0) {
            group.admins.push(group.members[0]);
        }
        
        await group.save();
        res.status(200).json({ message: 'Successfully left group', group });
    } catch (error) {
        console.error('Leave group error:', error);
        res.status(500).json({ message: 'Error leaving group' });
    }
};

exports.deleteGroup = async (req, res) => {
    try {
        const { groupId } = req.params;
        const group = await GroupChat.findById(groupId);
        
        if (!group) return res.status(404).json({ message: 'Group not found' });
        
        const isAdmin = group.createdBy.toString() === req.user._id.toString() ||
            group.admins.some(a => a.toString() === req.user._id.toString());
        if (!isAdmin) {
            return res.status(403).json({ message: 'Only admins can delete the group' });
        }
        
        await GroupChat.findByIdAndDelete(groupId);
        await GroupMessage.deleteMany({ groupId });
        
        res.status(200).json({ message: 'Group deleted successfully' });
    } catch (error) {
        console.error('Delete group error:', error);
        res.status(500).json({ message: 'Error deleting group' });
    }
};
