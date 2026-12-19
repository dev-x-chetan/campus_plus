const User = require('../models/User.model');
const Otp = require('../models/Otp.model');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const axios = require('axios');

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();
const isCollegeEmail = (email) => normalizeEmail(email).endsWith('@indoreinstitute.com');

const buildCookieOptions = () => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
});

// Generate JWT
const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
    try {
        const { name, email: rawEmail, collegeId, password, otp } = req.body;
        const email = normalizeEmail(rawEmail);
        const normalizedCollegeId = String(collegeId || '').trim().toUpperCase();

        if (!name || !email || !normalizedCollegeId || !password || !otp) {
            return res.status(400).json({ message: 'Please provide all fields including OTP' });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: 'Password must be at least 6 characters' });
        }

        if (!isCollegeEmail(email)) {
            return res.status(403).json({ message: 'Only @indoreinstitute.com email addresses are allowed to register.' });
        }

        // Verify OTP
        const otpRecord = await Otp.findOne({ email });
        if (!otpRecord) {
            return res.status(400).json({ message: 'OTP expired or not found. Please request a new one.' });
        }
        if (otpRecord.otp !== String(otp).trim()) {
            return res.status(400).json({ message: 'Invalid OTP' });
        }

        // Check if user exists
        const userExists = await User.findOne({ $or: [{ email }, { collegeId: normalizedCollegeId }] });
        if (userExists) {
            return res.status(400).json({ message: 'User already exists with that email or college ID' });
        }

        const user = new User({
            name: name.trim(),
            email,
            collegeId: normalizedCollegeId,
            password
        });
        
        user.anonUsername = user.generateAnonUsername();
        await user.save();

        if (user) {
            // Delete OTP after successful registration
            await Otp.deleteOne({ email });

            const token = generateToken(user._id);
            res.cookie('token', token, buildCookieOptions());

            res.status(201).json({
                _id: user._id,
                name: user.name,
                email: user.email,
                collegeId: user.collegeId,
                anonUsername: user.anonUsername,
                avatar: user.avatar,
                isOnboarded: user.isOnboarded,
                role: user.role,
                blockedUsers: user.blockedUsers || [],
                settings: user.settings,
                token
            });
        } else {
            res.status(400).json({ message: 'Invalid user data' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Auth user & get token
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
    try {
        const { emailOrId, password } = req.body;

        if (!emailOrId || !password) {
            return res.status(400).json({ message: 'Please provide email/college ID and password' });
        }

        // Find user by email or collegeId
        const user = await User.findOne({ 
            $or: [{ email: emailOrId.toLowerCase() }, { collegeId: emailOrId.toUpperCase() }] 
        });

        if (user && (await user.matchPassword(password))) {
            if (user.isSuspended) {
                return res.status(403).json({ message: 'Your account has been suspended. Please contact support.' });
            }

            const token = generateToken(user._id);
            res.cookie('token', token, buildCookieOptions());

            res.json({
                _id: user._id,
                name: user.name,
                email: user.email,
                collegeId: user.collegeId,
                anonUsername: user.anonUsername,
                avatar: user.avatar,
                bio: user.bio,
                branch: user.branch,
                year: user.year,
                interests: user.interests,
                isOnboarded: user.isOnboarded,
                role: user.role,
                blockedUsers: user.blockedUsers || [],
                settings: user.settings,
                token
            });
        } else {
            res.status(401).json({ message: 'Invalid credentials' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Logout user / clear cookie
// @route   POST /api/auth/logout
// @access  Public
const logoutUser = (req, res) => {
    const cookieOpts = buildCookieOptions();
    delete cookieOpts.maxAge;
    res.cookie('token', '', {
        ...cookieOpts,
        expires: new Date(0)
    });
    res.status(200).json({ message: 'Logged out successfully' });
};

// @desc    Get user profile
// @route   GET /api/auth/profile
// @access  Private
const getUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (user) {
            res.json({
                _id: user._id,
                name: user.name,
                email: user.email,
                collegeId: user.collegeId,
                anonUsername: user.anonUsername,
                avatar: user.avatar,
                bio: user.bio,
                branch: user.branch,
                year: user.year,
                interests: user.interests,
                isOnboarded: user.isOnboarded,
                role: user.role
            });
        } else {
            res.status(404).json({ message: 'User not found' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Complete onboarding
// @route   PUT /api/auth/onboarding
// @access  Private
const completeOnboarding = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (user) {
            user.branch = req.body.branch || user.branch;
            user.year = req.body.year || user.year;
            user.bio = req.body.bio !== undefined ? req.body.bio : user.bio;
            user.interests = req.body.interests || user.interests;
            if (req.body.avatar) user.avatar = req.body.avatar;
            user.isOnboarded = true;

            const updatedUser = await user.save();
            res.json({
                _id: updatedUser._id,
                name: updatedUser.name,
                email: updatedUser.email,
                collegeId: updatedUser.collegeId,
                anonUsername: updatedUser.anonUsername,
                avatar: updatedUser.avatar,
                bio: updatedUser.bio,
                branch: updatedUser.branch,
                year: updatedUser.year,
                interests: updatedUser.interests,
                isOnboarded: updatedUser.isOnboarded,
                role: updatedUser.role,
                blockedUsers: updatedUser.blockedUsers || [],
                settings: updatedUser.settings
            });
        } else {
            res.status(404).json({ message: 'User not found' });
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateUserProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const { name, bio, branch, year, interests, avatar } = req.body;
        if (typeof name === 'string' && name.trim()) user.name = name.trim();
        if (typeof bio === 'string') user.bio = bio.trim().slice(0, 160);
        if (typeof branch === 'string' && branch.trim()) user.branch = branch.trim();
        if (typeof year === 'string' && year.trim()) user.year = year.trim();
        if (Array.isArray(interests)) {
            user.interests = interests.map(i => String(i).trim()).filter(Boolean).slice(0, 20);
        }
        if (typeof avatar === 'string' && (avatar.startsWith('https://') || avatar.startsWith('http://'))) {
            user.avatar = avatar;
        }

        const updatedUser = await user.save();
        res.json({
            _id: updatedUser._id,
            name: updatedUser.name,
            email: updatedUser.email,
            collegeId: updatedUser.collegeId,
            anonUsername: updatedUser.anonUsername,
            avatar: updatedUser.avatar,
            bio: updatedUser.bio,
            branch: updatedUser.branch,
            year: updatedUser.year,
            interests: updatedUser.interests,
            isOnboarded: updatedUser.isOnboarded,
            role: updatedUser.role,
            blockedUsers: updatedUser.blockedUsers || [],
            settings: updatedUser.settings
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error updating profile' });
    }
};

// @desc    Update user settings
// @route   PUT /api/auth/settings
// @access  Private
const updateUserSettings = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const { messagePermission, publicProfile, notificationsEnabled } = req.body;
        user.settings = user.settings || {};

        if (['connections', 'everyone', 'nobody'].includes(messagePermission)) {
            user.settings.messagePermission = messagePermission;
        }
        if (typeof publicProfile === 'boolean') {
            user.settings.publicProfile = publicProfile;
        }
        if (typeof notificationsEnabled === 'boolean') {
            user.settings.notificationsEnabled = notificationsEnabled;
        }

        await user.save();
        res.json({ message: 'Settings saved successfully', settings: user.settings });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error updating settings' });
    }
};

// @desc    Change password for logged-in user
// @route   PUT /api/auth/password
// @access  Private
const updatePassword = async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({ message: 'Please provide current and new password' });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ message: 'New password must be at least 6 characters' });
        }

        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        const isMatch = await user.matchPassword(currentPassword);
        if (!isMatch) {
            return res.status(401).json({ message: 'Current password is incorrect' });
        }

        user.password = newPassword;
        await user.save();
        res.json({ message: 'Password updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error updating password' });
    }
};

// @desc    Send OTP to email
// @route   POST /api/auth/send-otp
// @access  Public
const sendOtp = async (req, res) => {
    try {
        const { email: rawEmail, type = 'register' } = req.body;
        const email = normalizeEmail(rawEmail);

        if (!email) {
            return res.status(400).json({ message: 'Email is required' });
        }

        // Restrict to college domain for new registrations
        if (type === 'register' && !isCollegeEmail(email)) {
            return res.status(403).json({ message: 'Only @indoreinstitute.com email addresses are allowed to register.' });
        }

        const userExists = await User.findOne({ email });

        if (type === 'register' && userExists) {
            return res.status(400).json({ message: 'User already exists with this email' });
        }

        if (type === 'reset' && !userExists) {
            return res.status(404).json({ message: 'No account found with this email' });
        }

        // Generate cryptographically secure 6-digit OTP
        const otp = crypto.randomInt(100000, 1000000).toString();

        // Delete any existing OTP for this email
        await Otp.deleteOne({ email });

        // Save new OTP
        await Otp.create({
            email,
            otp
        });

        // Send Email via Google Apps Script Web App
        const scriptUrl = process.env.GOOGLE_SCRIPT_URL;
        
        if (!scriptUrl) {
            console.error('GOOGLE_SCRIPT_URL is missing in environment variables');
            return res.status(500).json({ message: 'Email service configuration missing.' });
        }

        const response = await axios.post(scriptUrl, JSON.stringify({ email, otp }), {
            headers: {
                'Content-Type': 'text/plain',
            },
            maxRedirects: 5
        });

        const result = response.data;

        if (result.success) {
            res.status(200).json({ message: 'OTP sent successfully' });
        } else {
            console.error('GAS Error:', result.error);
            res.status(500).json({ message: 'Failed to send OTP. Please try again later.' });
        }

    } catch (error) {
        console.error('Error sending OTP:', error);
        res.status(500).json({ message: 'Failed to send OTP. Please try again later.' });
    }
};

// @desc    Reset Password
// @route   POST /api/auth/reset-password
// @access  Public
const resetPassword = async (req, res) => {
    try {
        const { email: rawEmail, otp, newPassword } = req.body;
        const email = normalizeEmail(rawEmail);

        if (!email || !otp || !newPassword) {
            return res.status(400).json({ message: 'Please provide email, OTP, and new password' });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ message: 'Password must be at least 6 characters' });
        }

        const otpRecord = await Otp.findOne({ email });
        if (!otpRecord) {
            return res.status(400).json({ message: 'OTP expired or not found. Please request a new one.' });
        }
        if (otpRecord.otp !== String(otp).trim()) {
            return res.status(400).json({ message: 'Invalid OTP' });
        }

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Hash new password manually since pre('save') only handles if isModified, but we can just set it and save
        user.password = newPassword;
        await user.save(); // The pre('save') hook will hash it!

        // Delete OTP
        await Otp.deleteOne({ email });

        res.status(200).json({ message: 'Password reset successful' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error resetting password' });
    }
};

module.exports = {
    registerUser,
    loginUser,
    logoutUser,
    getUserProfile,
    updateUserProfile,
    updateUserSettings,
    updatePassword,
    completeOnboarding,
    sendOtp,
    resetPassword
};
