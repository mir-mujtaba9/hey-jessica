import { NextFunction, Response } from 'express';
import dayjs from 'dayjs';
import User from '../../models/user.js';
import {
    comparePassword,
    fetchAccessAndRefreshToken,
    generateRandomToken,
    hashPassword,
    sendResponse,
} from '../../util/utilities.js';
import { sendEmail } from '../../services/email/sendgrid.js';
import { CONSTANTS } from '../../util/constants.js';
import { saveActionLog } from '../../middlewares/common/actionLog.middleware.js';
import { fetchS3SignedUrl } from '../../services/s3/s3.js';

export const userSignup = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, password, signupMethod, socialId } = req.body;

        const existingUser = await User.findOne({ email }).lean();

        if (existingUser) {
            return sendResponse(res, {
                statusCode: 400,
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

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.signup,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Signup successful. Please verify your email.',
            data: { _id: user._id, email: user.email },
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

export const resetPassword = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { email, token, newPassword } = req.body;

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

        const user = await User.findOne({ email }); // kept as Mongoose document to check password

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

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Login successful',
            data: {
                user: {
                    firstName: user.firstName,
                    lastName: user.lastName,
                    email: user.email,
                    profileImage: user.profileImage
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
        const { firstName, lastName } = req.body;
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

        user.firstName = firstName;
        user.lastName = lastName;
        await user.save();

        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.profileUpdated,
            userId: user._id,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile updated successfully',
            data: { firstName, lastName },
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
                firstName: 1,
                lastName: 1,
                email: 1,
                profileImage: 1,
                signupMethod: 1,
                isEmailVerified: 1,
                lastLoginTime: 1,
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

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile fetched successfully',
            data: { user },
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

        // Generate presigned URL
        // Key format: profile-images/userId/random-timestamp.ext
        const randomKey = generateRandomToken('a0', 8);
        const folder = 'profile-images/' + userId;

        const signedUrl = await fetchS3SignedUrl(folder, randomKey, mimeType);

        // Return signed URL for frontend to upload
        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Presigned URL generated',
            data: { signedUrl },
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

        // Construct public URL (assuming bucket is public or handled via CloudFront, 
        // but for now just storing key or direct S3 link)
        const bucket = process.env.S3_BUCKET_NAME;
        const region = process.env.S3_REGION;
        const fileUrl = `https://${bucket}.s3.${region}.amazonaws.com/${fileKey}`;

        user.profileImage = fileUrl;
        await user.save();

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile picture updated',
            data: { profileImage: fileUrl },
        });

    } catch (err) {
        next(err);
    }
}
