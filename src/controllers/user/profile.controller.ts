import { Response } from 'express';
import bcrypt from 'bcrypt';
import User from '../../models/user.js';
import Feedback from '../../models/feedback.js';
import { sendResponse } from '../../util/utilities.js';
import { saveErrorLog } from '../../middlewares/common/errorLog.middleware.js';
import { saveActionLog } from '../../middlewares/common/actionLog.middleware.js';
import { CONSTANTS } from '../../util/constants.js';

// ==================== EDIT PROFILE ====================

export const editProfile = async (req: any, res: Response) => {
    try {
        const { name } = req.body;
        const userId = req.user._id;

        // Update user name
        const user = await User.findByIdAndUpdate(
            userId,
            { name },
            { new: true, select: 'name email profileImage' }
        );

        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.profileUpdated,
            details: {
                name,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Profile updated successfully',
            data: { user },
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: req.user ? req.user._id : null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};

// ==================== NOTIFICATION SETTINGS ====================

export const updateNotificationSettings = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { emailNotifications, pushNotifications, smsNotifications } = req.body;

        const updateData: any = {};
        if (emailNotifications !== undefined) updateData.emailNotifications = emailNotifications;
        if (pushNotifications !== undefined) updateData.pushNotifications = pushNotifications;
        if (smsNotifications !== undefined) updateData.smsNotifications = smsNotifications;

        // Update notification settings
        const user = await User.findByIdAndUpdate(userId, updateData, {
            new: true,
            select: 'emailNotifications pushNotifications smsNotifications',
        });

        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.notificationSettingsUpdated,
            details: updateData,
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Notification settings updated successfully',
            data: {
                emailNotifications: user.emailNotifications,
                pushNotifications: user.pushNotifications,
                smsNotifications: user.smsNotifications,
            },
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: req.user ? req.user._id : null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};

// ==================== GET NOTIFICATION SETTINGS ====================

export const getNotificationSettings = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;

        const user = await User.findById(userId).select(
            'emailNotifications pushNotifications smsNotifications'
        );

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
            message: 'Notification settings retrieved successfully',
            data: {
                emailNotifications: user.emailNotifications,
                pushNotifications: user.pushNotifications,
                smsNotifications: user.smsNotifications,
            },
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: req.user ? req.user._id : null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};

// ==================== SUBMIT FEEDBACK ====================

export const submitFeedback = async (req: any, res: Response) => {
    try {
        const { feedback } = req.body;
        const userId = req.user._id;

        // Create feedback entry
        const feedbackEntry = new Feedback({
            userId,
            feedback,
        });
        await feedbackEntry.save();

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.feedbackSubmitted,
            details: {
                feedbackId: feedbackEntry._id,
                feedbackLength: feedback.length,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 201,
            success: true,
            message: 'Feedback submitted successfully',
            data: {},
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: req.user ? req.user._id : null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};

// ==================== DELETE ACCOUNT ====================

export const deleteAccount = async (req: any, res: Response) => {
    try {
        const { password } = req.body;
        const userId = req.user._id;

        // Get user
        const user = await User.findById(userId);

        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        // Verify password (skip for social login users)
        if (user.signupMethod === 'email' && user.password) {
            const isPasswordValid = await bcrypt.compare(password, user.password);

            if (!isPasswordValid) {
                return sendResponse(res, {
                    statusCode: 401,
                    success: false,
                    message: 'Invalid password',
                    data: {},
                });
            }
        }

        // Soft delete user
        user.isDeleted = true;
        user.deletedAt = new Date();
        await user.save();

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.accountDeleted,
            details: {
                email: user.email,
                signupMethod: user.signupMethod,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Account deleted successfully',
            data: {},
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: req.user ? req.user._id : null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};
