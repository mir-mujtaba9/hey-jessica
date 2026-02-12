import { RequestHandler } from 'express';
import { isValidObjectId } from 'mongoose';

import AssetLiabilityCategory from '../../models/assetLiabilityCategory.js';
import AssetLiabilityItem from '../../models/assetLiabilityItem.js';
import BudgetLineItem from '../../models/budgetLineItem.js';
import MonthlyBudget from '../../models/monthlyBudget.js';
import { sendResponse } from '../../util/utilities.js';
import { saveErrorLog } from '../common/errorLog.middleware.js';
import dayjs from 'dayjs';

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

// ==================== DUPLICATE NAME VALIDATION ====================

export const checkDuplicateAssetNames: RequestHandler = async (req: any, res, next) => {
    try {
        const { subCategoryId, items } = req.body;
        const userId = req.user._id;

        const existingItems = await AssetLiabilityItem.find({
            userId,
            categoryId: subCategoryId,
        }).lean();

        const existingNames = existingItems.map((item) => item.name.toLowerCase().trim());
        const duplicateNames: string[] = [];
        const newItemNames = new Set<string>();

        for (const item of items) {
            const lowerName = item.name.toLowerCase().trim();
            
            if (existingNames.includes(lowerName)) {
                duplicateNames.push(item.name);
            }
            
            if (newItemNames.has(lowerName)) {
                duplicateNames.push(item.name);
            }
            
            newItemNames.add(lowerName);
        }

        if (duplicateNames.length > 0) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: `Item(s) with the following name(s) already exist: ${duplicateNames.join(', ')}`,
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

export const checkDuplicateLiabilityNames: RequestHandler = async (req: any, res, next) => {
    try {
        const { subCategoryId, items } = req.body;
        const userId = req.user._id;

        const existingItems = await AssetLiabilityItem.find({
            userId,
            categoryId: subCategoryId,
        }).lean();

        const existingNames = existingItems.map((item) => item.name.toLowerCase().trim());
        const duplicateNames: string[] = [];
        const newItemNames = new Set<string>();

        for (const item of items) {
            const lowerName = item.name.toLowerCase().trim();
            
            if (existingNames.includes(lowerName)) {
                duplicateNames.push(item.name);
            }
            
            if (newItemNames.has(lowerName)) {
                duplicateNames.push(item.name);
            }
            
            newItemNames.add(lowerName);
        }

        if (duplicateNames.length > 0) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: `Item(s) with the following name(s) already exist: ${duplicateNames.join(', ')}`,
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

export const checkDuplicateBudgetNames: RequestHandler = async (req: any, res, next) => {
    try {
        const { categoryId, items } = req.body;
        const userId = req.user._id;

        const currentMonth = dayjs();
        const month = currentMonth.month() + 1;
        const year = currentMonth.year();

        const budget = await MonthlyBudget.findOne({ userId, month, year }).lean();
        
        if (!budget) {
            return next();
        }

        const existingItems = await BudgetLineItem.find({
            budgetId: budget._id,
            categoryId: categoryId,
        }).lean();

        const existingNames = existingItems.map((item) => item.name.toLowerCase().trim());
        const duplicateNames: string[] = [];
        const newItemNames = new Set<string>();

        for (const item of items) {
            const lowerName = item.name.toLowerCase().trim();
            
            if (existingNames.includes(lowerName)) {
                duplicateNames.push(item.name);
            }
            
            if (newItemNames.has(lowerName)) {
                duplicateNames.push(item.name);
            }
            
            newItemNames.add(lowerName);
        }

        if (duplicateNames.length > 0) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: `Item(s) with the following name(s) already exist: ${duplicateNames.join(', ')}`,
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

export const checkDuplicateAssetNameOnUpdate: RequestHandler = async (req: any, res, next) => {
    try {
        const { itemId } = req.params;
        const { name } = req.body;
        const userId = req.user._id;

        if (!name) {
            return next();
        }

        const currentItem = await AssetLiabilityItem.findOne({ _id: itemId, userId }).lean();
        
        if (!currentItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Asset item not found',
                data: {},
            });
        }

        if (name.toLowerCase().trim() === currentItem.name.toLowerCase().trim()) {
            return next();
        }

        const duplicateItem = await AssetLiabilityItem.findOne({
            userId,
            categoryId: currentItem.categoryId,
            name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
            _id: { $ne: itemId },
        }).lean();

        if (duplicateItem) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: `An item with the name '${name}' already exists in this category`,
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

export const checkDuplicateLiabilityNameOnUpdate: RequestHandler = async (req: any, res, next) => {
    try {
        const { itemId } = req.params;
        const { name } = req.body;
        const userId = req.user._id;

        if (!name) {
            return next();
        }

        const currentItem = await AssetLiabilityItem.findOne({ _id: itemId, userId }).lean();
        
        if (!currentItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Liability item not found',
                data: {},
            });
        }

        if (name.toLowerCase().trim() === currentItem.name.toLowerCase().trim()) {
            return next();
        }

        const duplicateItem = await AssetLiabilityItem.findOne({
            userId,
            categoryId: currentItem.categoryId,
            name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
            _id: { $ne: itemId },
        }).lean();

        if (duplicateItem) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: `An item with the name '${name}' already exists in this category`,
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

export const checkDuplicateBudgetNameOnUpdate: RequestHandler = async (req: any, res, next) => {
    try {
        const { itemId } = req.params;
        const { name } = req.body;
        const userId = req.user._id;

        if (!name) {
            return next();
        }

        const currentItem = await BudgetLineItem.findById(itemId).populate('budgetId').lean();
        
        if (!currentItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Budget item not found',
                data: {},
            });
        }

        if ((currentItem.budgetId as any).userId.toString() !== userId.toString()) {
            return sendResponse(res, {
                statusCode: 403,
                success: false,
                message: 'Unauthorized to update this budget item',
                data: {},
            });
        }

        if (name.toLowerCase().trim() === currentItem.name.toLowerCase().trim()) {
            return next();
        }

        const duplicateItem = await BudgetLineItem.findOne({
            budgetId: currentItem.budgetId,
            categoryId: currentItem.categoryId,
            name: { $regex: new RegExp(`^${name.trim()}$`, 'i') },
            _id: { $ne: itemId },
        }).lean();

        if (duplicateItem) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: `An item with the name '${name}' already exists in this category`,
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
