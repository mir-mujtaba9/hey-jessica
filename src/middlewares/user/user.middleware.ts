import { RequestHandler } from 'express';
import User from '../../models/user.js';
import {
    sendResponse,
    checkEmailDomain,
    checkInternalBlackListedEmailDomains
} from '../../util/utilities.js';
import { saveErrorLog } from '../common/errorLog.middleware.js';

export const isEmailAlreadyUsed: RequestHandler = async (
    req: any,
    res,
    next
) => {
    try {
        const email = req.body.email;

        const filter = {
            email,
        };

        if (req.user) {
            Object.assign(filter, {
                _id: {
                    $ne: req.user._id,
                },
            });
        }

        const emailRecord = await User.findOne(filter); // Use findOne instead of countDocuments for potentially better perf or same

        if (emailRecord) {
            return sendResponse(res, {
                statusCode: 409,
                success: false,
                message: 'An account with same email already exists',
                data: {},
            });
        }
        return next();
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

export const isValidEmailAddress: RequestHandler = async (
    req: any,
    res,
    next
) => {
    try {
        const email = req.body.email;

        const isValid = checkEmailDomain(email); // synchronous as per my util implementation

        if (!isValid) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Please enter a valid email',
                data: {},
            });
        }
        return next();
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
