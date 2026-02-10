import { Response } from 'express';
import { hashSync, compareSync } from 'bcrypt';
import crypto from 'crypto';
import jsonwebtoken from 'jsonwebtoken';
import { ObjectId } from 'mongoose';
import Joi from 'joi';
import randomatic from 'randomatic';
import MailChecker from 'mailchecker';
import { CONSTANTS } from './constants.js';

interface IResponsePayload {
    statusCode: number;
    success: boolean;
    message: string;
    data: any;
}

interface IJWTPayload {
    _id: ObjectId | string;
    email: string;
    type?: string;
    adminId?: ObjectId;
}

//utility functions
export const sendResponse: any = (res: Response, payload: IResponsePayload) => {
    return res.status(payload.statusCode).json({
        success: payload.success,
        message: payload.message,
        data: payload.data,
    });
};

export const hashPassword = (plainText: string) => {
    return hashSync(plainText, 10);
};

export const comparePassword = (
    enteredPassword: string,
    actualPassword: string,
) => {
    return compareSync(enteredPassword, actualPassword);
};

export const fetchAccessAndRefreshToken = (payload: any) => {
    const signOptions: any = {
        expiresIn: process.env.JWT_TOKEN_EXPIRY || '1h',
    };
    const refreshSignOptions: any = {
        expiresIn: process.env.JWT_REFRESH_TOKEN_EXPIRY || '7d',
    };

    return {
        accessToken:
            jsonwebtoken.sign(payload, (process.env.JWT_SECRET || 'secret') as string, signOptions),
        refreshToken:
            jsonwebtoken.sign(payload, (process.env.JWT_REFRESH_SECRET || 'refreshSecret') as string, refreshSignOptions),
    };
};

export const verifyJWTToken = (token: string) => {
    let actualToken = token;
    while (actualToken.toLowerCase().startsWith('bearer ')) {
        actualToken = actualToken.slice(7).trim();
    }
    return jsonwebtoken.verify(
        actualToken,
        process.env.JWT_SECRET || 'secret',
    );
};

export const verifyJWTRefreshToken = (token: string) => {
    let actualToken = token;
    while (actualToken.toLowerCase().startsWith('bearer ')) {
        actualToken = actualToken.slice(7).trim();
    }
    return jsonwebtoken.verify(
        actualToken,
        process.env.JWT_REFRESH_SECRET || 'refreshSecret',
    );
};

export const generateRandomToken = (pattern: string, length: number) => {
    // @ts-ignore
    return randomatic(pattern, length);
};

export const JoiObjectId = (message = 'valid id') =>
    Joi.string().regex(/^[0-9a-fA-F]{24}$/, message);

export const checkInternalBlackListedEmailDomains = (
    emailAddress: string,
): boolean => {
    let isBlackListed = false;

    let currentDomain = emailAddress.split('@')[1];
    let nextDot;

    do {
        if (
            new Set(CONSTANTS.INTERNAL_BLACKLISTED_EMAIL_DOMAINS).has(
                currentDomain,
            )
        ) {
            isBlackListed = true;
        }
    } while (
        (nextDot = currentDomain.indexOf('.')) !== -1 &&
        (currentDomain = currentDomain.slice(nextDot + 1))
    );

    return isBlackListed;
};

export const checkEmailDomain = (emailAddress: string): boolean => {
    let isValid = false;

    if (MailChecker.isValid(emailAddress)) {
        const isEmailDomainBlackListed =
            checkInternalBlackListedEmailDomains(emailAddress);

        if (!isEmailDomainBlackListed) {
            isValid = true;
        }
    }

    return isValid;
};
