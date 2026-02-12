import { Response, NextFunction } from 'express';
import { sendResponse, verifyJWTToken } from '../../util/utilities.js';
import User from '../../models/user.js';
import { saveErrorLog } from './errorLog.middleware.js';

interface IJWTPayload {
    _id: string;
    email: string;
    type?: string;
}

export const auth = async (req: any, res: Response, next: NextFunction) => {
    try {
        const { authorization = '' } = req.headers;

        if (!authorization || authorization === '') {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Access restricted',
                data: {},
            });
        }

        const jwtDecoded = verifyJWTToken(authorization) as IJWTPayload;

        const user = await User.findOne(
            {
                _id: jwtDecoded._id,
                email: jwtDecoded.email,
                isDeleted: false,
            }
        ).lean();

        if (!user) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Invalid access',
                data: {},
            });
        }

        Object.assign(req, {
            user: {
                ...user
            },
        });

        next();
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
            statusCode: 401,
            success: false,
            message: 'Invalid access',
            data: {},
        });
    }
};
