import { Router } from 'express';
import {
    editProfile,
    updateNotificationSettings,
    getNotificationSettings,
    submitFeedback,
    deleteAccount,
} from '../../controllers/user/profile.controller.js';
import { auth } from '../../middlewares/common/auth.middleware.js';
import schemaValidator from '../../validators/schemaValidator.js';

const router = Router();

// Edit Profile
router.put('/profile', auth, schemaValidator('/user/profile'), editProfile);

// Notification Settings
router.get('/notification-settings', auth, getNotificationSettings);
router.put('/notification-settings', auth, schemaValidator('/user/notification-settings'), updateNotificationSettings);

// Feedback
router.post('/feedback', auth, schemaValidator('/user/feedback'), submitFeedback);

// Delete Account
router.delete('/account', auth, schemaValidator('/user/account'), deleteAccount);

export default router;
