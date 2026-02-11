import { RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';

import AssetLiabilityCategory from '../../models/assetLiabilityCategory.js';
import AssetLiabilityItem from '../../models/assetLiabilityItem.js';
import { sendResponse } from '../../util/utilities.js';
import { saveErrorLog } from '../common/errorLog.middleware.js';

export const isValidCategoryId: RequestHandler = async (req: any, res, next) => {
    try {
        const { subCategoryId } = req.body;

        if (!subCategoryId || !isValidObjectId(subCategoryId)) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid subCategoryId',
                data: {},
            });
        }

        const category = await AssetLiabilityCategory.findById(subCategoryId);

        if (!category) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Category not found',
                data: {},
            });
        }

        // Check if category has parent (must be subcategory)
        if (!category.parentId) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Items can only be added to subcategories, not parent categories',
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

export const isValidAssetCategoryId: RequestHandler = async (req: any, res, next) => {
    try {
        const { subCategoryId } = req.body;

        const category = await AssetLiabilityCategory.findById(subCategoryId);

        if (category && category.type !== 'ASSET') {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Category must be of type ASSET',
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

export const isValidLiabilityCategoryId: RequestHandler = async (req: any, res, next) => {
    try {
        const { subCategoryId } = req.body;

        const category = await AssetLiabilityCategory.findById(subCategoryId);

        if (category && category.type !== 'LIABILITY') {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Category must be of type LIABILITY',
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

export const isValidItemId: RequestHandler = async (req: any, res, next) => {
    try {
        const { itemId } = req.params;

        if (!itemId || !isValidObjectId(itemId)) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid itemId',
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
