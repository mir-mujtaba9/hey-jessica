import express from 'express';
import {
    createProfile,
    userLogin,
    userSignup,
    registerUser,
    resendOtp,
    refreshToken,
    verifyEmail,
    getProfileUploadUrl,
    confirmProfilePictureUpload,
    forgotPassword,
    resetPassword,
    verifyPasswordResetToken,
    getProfile,
    googleTokenLogin
} from '../../controllers/user/auth.controller.js';
import schemaValidator from '../../validators/schemaValidator.js';
import { isEmailAlreadyUsed, isValidEmailAddress } from '../../middlewares/user/user.middleware.js';
import { auth } from '../../middlewares/common/auth.middleware.js';
import multer from 'multer';
import { uploadProfilePicture } from '../../controllers/user/auth.controller.js';

const router = express.Router();

// Register User (Pre-Signup)
router.post(
    '/register-user',
    schemaValidator('/user/register-user'),
    isValidEmailAddress,
    isEmailAlreadyUsed,
    registerUser
);

// Resend OTP
router.post(
    '/resend-otp',
    schemaValidator('/user/resend-otp'),
    resendOtp
);

// Refresh Token
router.post(
    '/refresh-token',
    schemaValidator('/user/refresh-token'),
    refreshToken
);

// Signup
router.post(
    '/signup',
    schemaValidator('/user/signup'),
    isValidEmailAddress,
    userSignup
);

// Verify Email
router.post(
    '/verify-email',
    schemaValidator('/user/verify-email'),
    verifyEmail
);

// Login
router.post(
    '/login',
    schemaValidator('/user/login'),
    userLogin
);

// Forgot Password
router.post(
    '/forgot-password',
    schemaValidator('/user/forgot-password'),
    forgotPassword
);

// Verify Password Reset Token
router.post(
    '/verify-password-reset-token',
    schemaValidator('/user/verify-password-reset-token'),
    verifyPasswordResetToken
);

// Reset Password
router.post(
    '/reset-password',
    schemaValidator('/user/reset-password'),
    resetPassword
);

// Create Profile (Update Name)
// router.post(
//     '/create-profile',
//     auth,
//     schemaValidator('/user/create-profile'),
//     createProfile
// );

// Get Profile
router.get(
    '/profile',
    auth,
    getProfile
);

// Generate presigned URL for direct S3 profile picture upload
router.post(
    '/profile-upload-url',
    auth,
    schemaValidator('/user/profile-upload-url'),
    getProfileUploadUrl
);

// Upload Profile Picture (server-side upload via multipart/form-data)
const upload = multer({ storage: multer.memoryStorage() });
router.post(
    '/upload-profile-picture',
    auth,
    upload.single('file'),
    uploadProfilePicture
);

router.post(
    '/confirm-profile-picture',
    auth,
    schemaValidator('/user/confirm-profile-picture'),
    confirmProfilePictureUpload
);

// Google Token Login - Verify ID token from frontend
router.post(
    '/google/token',
    schemaValidator('/user/google-token-login'),
    googleTokenLogin
);

export default router;
