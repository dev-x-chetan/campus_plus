const mongoose = require('mongoose');

const groupMessageSchema = new mongoose.Schema({
    groupId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'GroupChat',
        required: true
    },
    senderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    text: {
        type: String,
        trim: true
    },
    attachment: {
        type: Object,
        default: null
    },
    replyToId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'GroupMessage',
        default: null
    },
    isEdited: {
        type: Boolean,
        default: false
    },
    readBy: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }]
}, {
    timestamps: true
});

// TTL Index: Delete documents 30 days (2592000 seconds) after their creation
groupMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

module.exports = mongoose.model('GroupMessage', groupMessageSchema);
