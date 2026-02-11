import { RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';

import AssetLiabilityCategory from '../../models/assetLiabilityCategory.js';
import AssetLiabilityItem from '../../models/assetLiabilityItem.js';
import { sendResponse } from '../../util/utilities.js';
import { saveErrorLog } from '../common/errorLog.middleware.js';

export const isValidCategoryId: RequestHandler = async (req: any, res, next) => {
    try {
        const { items } = req.body;

        if (!items || !Array.isArray(items) || items.length === 0) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Items array is required',
                data: {},
            });
        }

        // Check all category IDs
        for (const item of items) {
            if (!item.categoryId || !isValidObjectId(item.categoryId)) {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'Invalid categoryId',
                    data: {},
                });
            }

            const category = await AssetLiabilityCategory.findById(item.categoryId);

            if (!category) {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: `Category not found for id: ${item.categoryId}`,
                    data: {},
                });
            }

            // Check if category has parent (must be subcategory)
            if (!category.parentId) {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'Items can only be added to subcategories',
                    data: {},
                });
            }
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
        const { items } = req.body;

        // Check all categories are of type ASSET
        for (const item of items) {
            const category = await AssetLiabilityCategory.findById(item.categoryId);

            if (category && category.type !== 'ASSET') {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'All categories must be of type ASSET',
                    data: {},
                });
            }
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
        const { items } = req.body;

        // Check all categories are of type LIABILITY
        for (const item of items) {
            const category = await AssetLiabilityCategory.findById(item.categoryId);

            if (category && category.type !== 'LIABILITY') {
                return sendResponse(res, {
                    statusCode: 400,
                    success: false,
                    message: 'All categories must be of type LIABILITY',
                    data: {},
                });
            }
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
