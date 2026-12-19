const express = require('express');
const router = express.Router();
const { 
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
} = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth.middleware');

router.post('/send-otp', sendOtp);
router.post('/reset-password', resetPassword);
router.post('/register', registerUser);
router.post('/login', loginUser);
router.post('/logout', logoutUser);
router.route('/profile').get(protect, getUserProfile).put(protect, updateUserProfile);
router.route('/settings').put(protect, updateUserSettings);
router.route('/password').put(protect, updatePassword);
router.route('/onboarding').put(protect, completeOnboarding);

module.exports = router;
