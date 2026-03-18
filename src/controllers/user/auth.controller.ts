import { NextFunction, Response } from 'express';
import dayjs from 'dayjs';
import jsonwebtoken from 'jsonwebtoken';
import User from '../../models/user.js';
import {
    comparePassword,
    fetchAccessAndRefreshToken,
    generateRandomToken,
    hashPassword,
    sendResponse,
    verifyJWTToken,
} from '../../util/utilities.js';
import { sendEmail } from '../../services/email/sendgrid.js';
import { CONSTANTS } from '../../util/constants.js';
import { saveActionLog } from '../../middlewares/common/actionLog.middleware.js';
import { getPresignedUploadUrl, uploadFileToS3, S3_FOLDERS, resolveFileUrl } from '../../services/s3/s3.js';
import { unlinkSync, writeFileSync, mkdirSync } from 'fs';
import { verifyJWTRefreshToken } from '../../util/utilities.js';
import { verifyGoogleToken } from '../../util/googleAuth.js';

export const resendOtp = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({ email });

        if (!user) {
            // Check reference project: usually return generic message or 404.
            // But for auth flows often 400.
            return sendResponse(res, {
                statusCode: 404, // OR 400
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        if (user.isEmailVerified) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Email already verified',
                data: {},
            });
        }

        // Generate new OTP
        const skipEmail = process.env.SKIP_EMAIL_SENDING === 'true';
        // Use numeric 6-digit OTP for user-facing verification codes
        const randomToken = skipEmail
            ? (process.env.DEV_MODE_RESEND_OTP || '654321')
            : generateRandomToken('a0', 32);

        user.emailVerificationToken = randomToken;
        user.recentEmailVerificationRequestedTime = new Date();
        user.recentEmailVerificationExpiryTime = dayjs().add(24, 'hour').toDate();
        await user.save();

        if (!skipEmail) {
            const emailTemplate = CONSTANTS.EMAIL_TEMPLATES.verifyEmail
                .replace('@USER_NAME', user.name || 'User')
                .replace('@RANDOM_TOKEN', randomToken);

            await sendEmail({
                to: email,
                subject: 'Resend Verification Email',
                html: emailTemplate,
                from: { email: process.env.FROM_EMAIL || 'support@example.com' }
            });
        } else {
            console.log('='.repeat(60));
            console.log('DEV MODE: Resend Email sending skipped');
            console.log(`Resend Verification Token for ${email}: ${randomToken}`);
            console.log('='.repeat(60));
        }

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.userResendOtp,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Verification Code Sent Successfully',
            data: {},
        });

    } catch (err) {
        next(err);
    }
};

export const refreshToken = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { refreshToken } = req.body;

        const decoded: any = verifyJWTRefreshToken(refreshToken);

        // Ensure user still exists
        const user = await User.findById(decoded._id).lean();
        if (!user) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Invalid token',
                data: {},
            });
        }

        // Generate new tokens
        const tokens = fetchAccessAndRefreshToken({ _id: user._id, email: user.email });

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.refreshToken,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Token Refreshed Successfully',
            data: { ...tokens },
        });

    } catch (err) {
        // If verify fails, it throws
        return sendResponse(res, {
            statusCode: 403, // or 401
            success: false,
            message: 'Invalid or expired refresh token',
            data: {},
        });
    }
};

export const registerUser = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, name } = req.body;

        const existingUser = await User.findOne({ email }).lean();

        if (existingUser) {
            // If user exists and is verified, return error. 
            // If user exists but NOT verified, we could resend token, but for now let's just say email used.
            // Actually, for a "pre-signup" check, if they claim the email, they should be able to verify it.
            // But to keep it simple and secure:
            return sendResponse(res, {
                statusCode: 400, // Or 409
                success: false,
                message: 'Email already in use',
                data: {},
            });
        }

        // Use hardcoded OTP in dev mode, otherwise generate random token
        const skipEmail = process.env.SKIP_EMAIL_SENDING === 'true';
        const randomToken = skipEmail
            ? (process.env.DEV_MODE_OTP || '123456')
            : generateRandomToken('a0', 32);

        const user = await new User({
            email,
            name,
            // No password yet
            signupMethod: 'email',
            isEmailVerified: false,
            emailVerificationToken: randomToken,
            recentEmailVerificationRequestedTime: new Date(),
            // Set expiry to 24 hours from now
            recentEmailVerificationExpiryTime: dayjs().add(24, 'hour').toDate()
        }).save();

        // Send Verification Email (skip in dev mode)
        if (!skipEmail) {
            const emailTemplate = CONSTANTS.EMAIL_TEMPLATES.signup
                .replace('@USER_NAME', name || 'User')
                .replace('@RANDOM_TOKEN', randomToken);

            await sendEmail({
                to: email,
                subject: 'Welcome to App - Verify Email',
                html: emailTemplate,
                from: { email: process.env.FROM_EMAIL || 'support@example.com' }
            });
        } else {
            console.log('='.repeat(60));
            console.log('DEV MODE: Email sending skipped');
            console.log(`Verification Token for ${email}: ${randomToken}`);
            console.log('='.repeat(60));
        }

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.userRegisteredPreSignup,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Registration successful. Please verify your email.',
            data: { _id: user._id, email: user.email, name: user.name },
        });

    } catch (err) {
        next(err);
    }
};

export const userSignup = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, password, signupMethod, socialId } = req.body;

        let user: any;

        const existingUser = await User.findOne({ email }); // Get document to save later

        if (existingUser) {
            // Check if this is a "pre-signup" user: verification completed, but no password set
            // And signup method is email
            const isPreSignupUser =
                existingUser.signupMethod === 'email' &&
                !existingUser.password &&
                existingUser.isEmailVerified;

            if (isPreSignupUser) {
                // Update existing user
                user = existingUser;
                user.password = password; // Will be hashed by pre-save hook
                // socialId and signupMethod are already correct/compatible
                // We might want to clear verification fields or reset other things if needed, 
                // but usually they are already cleared by verifyEmail.

                // If we want to support setting socialId if they switch to social login? 
                // schema says socialId forbidden if email.

                await user.save();

                // Log signup action for this user as well, or maybe a different log?
                // Keeping it as signup is fine.
            } else {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'Email already in use',
                    data: {},
                });
            }
        } else {
            // New User Logic
            // Use hardcoded OTP in dev mode, otherwise generate random token
            const skipEmail = process.env.SKIP_EMAIL_SENDING === 'true';
            const randomToken = skipEmail
                ? (process.env.DEV_MODE_OTP || '123456')
                : generateRandomToken('a0', 32);

            user = await new User({
                email,
                password: password || undefined, // Don't hash here - the pre-save hook will handle it
                signupMethod,
                socialId,
                emailVerificationToken: randomToken,
                recentEmailVerificationRequestedTime: new Date(),
                // Set expiry to 24 hours from now
                recentEmailVerificationExpiryTime: dayjs().add(24, 'hour').toDate()
            }).save();

            // Send Verification Email (skip in dev mode)
            if (!skipEmail) {
                const emailTemplate = CONSTANTS.EMAIL_TEMPLATES.signup
                    .replace('@USER_NAME', 'User') // We don't have name yet
                    .replace('@RANDOM_TOKEN', randomToken);
                await sendEmail({
                    to: email,
                    subject: 'Welcome to App - Verify Email',
                    html: emailTemplate,
                    from: { email: process.env.FROM_EMAIL || 'support@example.com' }
                });
            } else {
                console.log('='.repeat(60));
                console.log('DEV MODE: Email sending skipped');
                console.log(`Verification Token for ${email}: ${randomToken}`);
                console.log('='.repeat(60));
            }
        }

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.signup,
            userId: user._id,
        });

        const tokens = fetchAccessAndRefreshToken({ _id: user._id, email: user.email });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Signup successful.',
            data: {
                _id: user._id,
                email: user.email,
                ...tokens
            },
        });
    } catch (err) {
        next(err);
    }
};

export const verifyEmail = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, token } = req.body;

        const user = await User.findOne({
            email,
            emailVerificationToken: token
        });

        if (!user) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid email or token',
                data: {},
            });
        }

        if (dayjs().isAfter(dayjs(user.recentEmailVerificationExpiryTime))) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Token expired',
                data: {},
            });
        }

        user.isEmailVerified = true;
        user.emailVerificationToken = null;
        user.recentEmailVerificationRequestedTime = null;
        user.recentEmailVerificationExpiryTime = null;
        await user.save();

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.emailAddressVerified,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Email verified successfully',
            data: {},
        });

    } catch (err) {
        next(err);
    }
};

export const forgotPassword = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email } = req.body;

        const user = await User.findOne({ email });

        if (!user) {
            // Don't reveal if email exists
            return sendResponse(res, {
                statusCode: 200,
                success: true,
                message: 'If your email is registered, you will receive a password reset link.',
                data: {},
            });
        }

        // Use hardcoded token in dev mode
        const skipEmail = process.env.SKIP_EMAIL_SENDING === 'true';
        const resetToken = skipEmail
            ? (process.env.DEV_MODE_OTP || '123456')
            : generateRandomToken('a0', 32);

        user.passwordResetToken = resetToken;
        user.passwordResetExpiry = dayjs().add(1, 'hour').toDate();
        await user.save();

        // Send reset email (skip in dev mode)
        if (!skipEmail) {
            // TODO: Implement password reset email template
            await sendEmail({
                to: email,
                subject: 'Password Reset Request',
                html: `Your password reset token is: ${resetToken}`,
                from: { email: process.env.FROM_EMAIL || 'support@example.com' }
            });
        } else {
            console.log('='.repeat(60));
            console.log('DEV MODE: Password reset email skipped');
            console.log(`Reset Token for ${email}: ${resetToken}`);
            console.log('='.repeat(60));
        }

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.forgotPassword,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'If your email is registered, you will receive a password reset link.',
            data: {},
        });
    } catch (err) {
        next(err);
    }
};

export const verifyPasswordResetToken = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, token } = req.body;

        const user = await User.findOne({
            email,
            passwordResetToken: token
        });

        if (!user) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid email or reset token',
                data: {},
            });
        }

        // Check if token has expired
        if (dayjs().isAfter(dayjs(user.passwordResetExpiry))) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Reset token has expired',
                data: {},
            });
        }

        // Generate a short-lived session token (10 minutes)
        const signOptions: any = { expiresIn: '10m' };
        const resetSessionToken = jsonwebtoken.sign(
            { _id: user._id, email: user.email, type: 'PASSWORD_RESET' },
            (process.env.JWT_SECRET || 'secret') as string,
            signOptions
        );

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Token verified successfully',
            data: { resetSessionToken },
        });

    } catch (err) {
        next(err);
    }
};

export const resetPassword = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { newPassword } = req.body;
        const { authorization } = req.headers;

        if (!authorization) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Reset session token is required',
                data: {},
            });
        }

        // Verify the reset session token
        const decoded = verifyJWTToken(authorization) as any;

        if (!decoded || decoded.type !== 'PASSWORD_RESET') {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Invalid or expired reset session token',
                data: {},
            });
        }

        const user = await User.findById(decoded._id);

        if (!user || !user.passwordResetToken) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid user or reset process has already completed',
                data: {},
            });
        }

        // Update password (pre-save hook will hash it)
        user.password = newPassword;
        user.passwordResetToken = null;
        user.passwordResetExpiry = null;
        await user.save();

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.resetPassword,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Password reset successfully',
            data: {},
        });
    } catch (err) {
        // If JWT verify fails, it might throw
        if (err instanceof jsonwebtoken.JsonWebTokenError) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Invalid or expired reset session token',
                data: {},
            });
        }
        next(err);
    }
};

export const userLogin = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, password } = req.body;

        // const user = await User.findOne({ email, isDeleted: false }); // kept as Mongoose document to check password
        const user = await User.findOne({ email, isDeleted: false }); // kept as Mongoose document to check password

        console.log(await User.findOne({ email, isDeleted: false }));

        if (!user) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid credentials',
                data: {},
            });
        }

        if (user.signupMethod === 'email' && user.password) {
            const isMatch = comparePassword(password, user.password);
            if (!isMatch) {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'Invalid credentials',
                    data: {},
                });
            }
        }

        if (!user.isEmailVerified) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Email not verified',
                data: {},
            });
        }

        const tokens = fetchAccessAndRefreshToken({ _id: user._id, email: user.email });

        user.lastLoginTime = new Date();
        await user.save();

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.signin,
            userId: user._id,
        });

        const profileImageDetails = await resolveFileUrl(user.profileImageKey, user.profileImage);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Login successful',
            data: {
                user: {
                    name: user.name,
                    email: user.email,
                    profileImage: profileImageDetails.url,
                    profileImageKey: profileImageDetails.fileKey,
                },
                ...tokens
            },
        });

    } catch (err) {
        next(err);
    }
};

export const createProfile = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { name } = req.body;
        const userId = req.user._id;

        const user = await User.findById(userId);
        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        user.name = name;
        await user.save();

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.profileUpdated,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile updated successfully',
            data: { name },
        });

    } catch (err) {
        next(err);
    }
};

export const getProfile = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = req.user._id;

        const user = await User.findOne(
            { _id: userId },
            {
                // User-facing fields only
                name: 1,
                email: 1,
                profileImage: 1,
                profileImageKey: 1,
                signupMethod: 1,
                isEmailVerified: 1,
                lastLoginTime: 1,
                hasOnboarded: 1,
                createdAt: 1,
            }
        ).lean();

        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        const profileImageDetails = await resolveFileUrl(user.profileImageKey, user.profileImage);
        const enrichedUser = {
            ...user,
            profileImage: profileImageDetails.url,
            profileImageKey: profileImageDetails.fileKey,
        };

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile fetched successfully',
            data: { user: enrichedUser },
        });

    } catch (err) {
        next(err);
    }
};

export const getProfileUploadUrl = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = req.user._id;
        const { mimeType } = req.body; // e.g., 'image/jpeg'

        // Generate presigned URL (server returns a signed PUT URL)
        const folder = S3_FOLDERS.PROFILE_PICTURES; // will produce key like 'profile-pictures/<uuid>.ext'
        const { signedUrl, fileKey } = await getPresignedUploadUrl(folder, mimeType);

        // Return signed URL for frontend to upload
        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Presigned URL generated',
            data: { signedUrl, fileKey },
        });
    } catch (err) {
        next(err);
    }
};

export const confirmProfilePictureUpload = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = req.user._id;
        const { fileKey } = req.body; // The key where file was uploaded

        const user = await User.findById(userId);
        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        user.profileImageKey = fileKey;
        user.profileImage = undefined;
        await user.save();

        const profileImageDetails = await resolveFileUrl(user.profileImageKey, null);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile picture updated',
            data: {
                profileImage: profileImageDetails.url,
                profileImageKey: profileImageDetails.fileKey,
            },
        });

    } catch (err) {
        next(err);
    }
};

export const uploadProfilePicture = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const userId = req.user._id;

        if (!req.file) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'No file uploaded',
                data: {},
            });
        }

        let tempPath = req.file.path;

        // If multer used memoryStorage, write buffer to a temp file first
        if (!tempPath && req.file.buffer) {
            const uploadsDir = 'uploads';
            try { mkdirSync(uploadsDir, { recursive: true }); } catch (e) { /* ignore */ }
            const filename = `${userId}-${Date.now()}-${(req.file.originalname || 'upload')}`;
            tempPath = `${uploadsDir}/${filename}`;
            writeFileSync(tempPath, req.file.buffer);
        }

        // Upload the temp file to S3 under the profile pictures folder
        const fileKey = await uploadFileToS3(tempPath, S3_FOLDERS.PROFILE_PICTURES);

        // Clean up temp file
        try { if (tempPath) unlinkSync(tempPath); } catch (e) { /* ignore */ }

        if (!fileKey) {
            return sendResponse(res, {
                statusCode: 500,
                success: false,
                message: 'Failed to upload to S3',
                data: {},
            });
        }

        const user = await User.findById(userId);
        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        user.profileImageKey = fileKey;
        user.profileImage = undefined;
        await user.save();

        const profileImageDetails = await resolveFileUrl(user.profileImageKey, null);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile picture uploaded',
            data: {
                profileImage: profileImageDetails.url,
                profileImageKey: profileImageDetails.fileKey,
            },
        });

    } catch (err) {
        next(err);
    }
};

// Google Token Login - Verify Google ID token from frontend
export const googleTokenLogin = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { idToken } = req.body;

        if (!idToken) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Google ID token is required',
                data: {},
            });
        }

        // Verify the Google ID token
        const googleUser = await verifyGoogleToken(idToken);

        if (!googleUser || !googleUser.email) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Invalid Google token',
                data: {},
            });
        }

        // Check if Google email is verified
        if (!googleUser.email_verified) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Google email not verified',
                data: {},
            });
        }

        // Check if user already exists with this Google ID
        let user = await User.findOne({ 
            socialId: googleUser.sub, 
            signupMethod: 'google' 
        });

        let isNewUser = false;

        if (!user) {
            // Check if user exists with this email (from different signup method)
            const existingUser = await User.findOne({ email: googleUser.email });

            if (existingUser) {
                // User exists with different signup method
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'An account with this email already exists. Please login using your email and password.',
                    data: {},
                });
            }

            // Create new user
            user = await User.create({
                name: googleUser.name || '',
                email: googleUser.email,
                signupMethod: 'google',
                socialId: googleUser.sub,
                profileImage: googleUser.picture || '',
                profileImageKey: undefined,
                isEmailVerified: true, // Google emails are verified
                hasOnboarded: false,
            });

            isNewUser = true;

            // Log signup action
            await saveActionLog({
                logType: CONSTANTS.LOG_TYPES.user.socialSignup,
                userId: user._id,
            });
        } else {
            // Existing user, log signin action
            await saveActionLog({
                logType: CONSTANTS.LOG_TYPES.user.socialSignin,
                userId: user._id,
            });
        }

        // Generate JWT tokens
        const tokens = fetchAccessAndRefreshToken({ 
            _id: user._id, 
            email: user.email 
        });

        // Update last login time
        user.lastLoginTime = new Date();
        await user.save();

        const profileImageDetails = await resolveFileUrl(user.profileImageKey, user.profileImage);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: isNewUser ? 'Account created successfully' : 'Login successful',
            data: {
                user: {
                    _id: user._id,
                    name: user.name,
                    email: user.email,
                    profileImage: profileImageDetails.url,
                    profileImageKey: profileImageDetails.fileKey,
                    hasOnboarded: user.hasOnboarded,
                    isEmailVerified: user.isEmailVerified,
                },
                isNewUser,
                ...tokens,
            },
        });

    } catch (err) {
        next(err);
    }
}
