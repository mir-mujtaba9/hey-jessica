import { Response } from 'express';
import { isValidObjectId } from 'mongoose';
import dayjs from 'dayjs';

import AssetLiabilityCategory from '../../models/assetLiabilityCategory.js';
import AssetLiabilityItem from '../../models/assetLiabilityItem.js';
import AssetLiabilityHistory from '../../models/assetLiabilityHistory.js';
import NetWorthSnapshot from '../../models/netWorthSnapshot.js';
import BudgetCategory from '../../models/budgetCategory.js';
import BudgetLineItem from '../../models/budgetLineItem.js';
import MonthlyBudget from '../../models/monthlyBudget.js';

import { sendResponse } from '../../util/utilities.js';
import { saveErrorLog } from '../../middlewares/common/errorLog.middleware.js';
import { saveActionLog } from '../../middlewares/common/actionLog.middleware.js';
import { CONSTANTS } from '../../util/constants.js';

// Helper function to calculate percentage
const calculatePercentage = (value: number, total: number): number => {
    if (total === 0) return 0;
    return Math.round((value / total) * 100 * 100) / 100;
};

// Helper function to calculate change from previous month
const calculateChange = (current: number, previous: number) => {
    if (previous === 0) {
        return {
            amount: current,
            percentage: current > 0 ? 100 : 0,
        };
    }
    const amount = current - previous;
    const percentage = (amount / previous) * 100;
    return {
        amount: Math.round(amount * 100) / 100,
        percentage: Math.round(percentage * 100) / 100,
    };
};

// Helper function to get start and end of month
const getMonthRange = (monthString: string) => {
    const startOfMonth = dayjs(monthString).startOf('month').toDate();
    const endOfMonth = dayjs(monthString).endOf('month').toDate();
    return { startOfMonth, endOfMonth };
};

// Helper function to recalculate net worth for a user and month
const recalculateNetWorth = async (userId: any, date: Date) => {
    const startOfMonth = dayjs(date).startOf('month').toDate();
    const endOfMonth = dayjs(date).endOf('month').toDate();

    // Get all asset items
    const assetItems = await AssetLiabilityItem.find({
        userId,
        lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
    }).populate('categoryId');

    // Get all liability items
    const liabilityItems = await AssetLiabilityItem.find({
        userId,
        lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
    }).populate('categoryId');

    // Filter assets and liabilities
    const assets = assetItems.filter((item: any) => item.categoryId?.type === 'ASSET');
    const liabilities = liabilityItems.filter((item: any) => item.categoryId?.type === 'LIABILITY');

    const totalAssets = assets.reduce((sum, item) => sum + (item.value || 0), 0);
    const totalLiabilities = liabilities.reduce((sum, item) => sum + (item.value || 0), 0);
    const netWorth = totalAssets - totalLiabilities;

    // Check if snapshot exists
    const existingSnapshot = await NetWorthSnapshot.findOne({
        userId,
        date: { $gte: startOfMonth, $lte: endOfMonth },
    });

    if (existingSnapshot) {
        // Update existing snapshot
        existingSnapshot.totalAssets = totalAssets;
        existingSnapshot.totalLiabilities = totalLiabilities;
        existingSnapshot.netWorth = netWorth;
        await existingSnapshot.save();
        return existingSnapshot;
    } else {
        // Create new snapshot
        const snapshot = new NetWorthSnapshot({
            userId,
            date: startOfMonth,
            totalAssets,
            totalLiabilities,
            netWorth,
        });
        await snapshot.save();
        return snapshot;
    }
};

// ==================== ASSET APIS ====================

export const addAssets = async (req: any, res: Response) => {
    try {
        const { subCategoryId, items } = req.body;
        const userId = req.user._id;

        const createdItems = [];
        const now = new Date();

        // Create all items in parallel
        const itemCreationPromises = items.map(async (item: any) => {
            const assetItem = new AssetLiabilityItem({
                userId,
                categoryId: subCategoryId,
                name: item.name,
                value: item.value,
                lastUpdated: now,
            });
            await assetItem.save();

            // Create history entry
            const historyEntry = new AssetLiabilityHistory({
                itemId: assetItem._id,
                value: item.value,
                date: now,
            });
            await historyEntry.save();

            return assetItem;
        });

        const createdAssets = await Promise.all(itemCreationPromises);
        createdItems.push(...createdAssets);

        // Recalculate net worth
        await recalculateNetWorth(userId, now);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.assetsAdded,
            details: {
                itemsCount: items.length,
                subCategoryId,
                items: createdItems.map((item) => ({
                    id: item._id,
                    name: item.name,
                    value: item.value,
                })),
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 201,
            success: true,
            message: 'Assets added successfully',
            data: {
                items: createdItems,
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

export const fetchAssets = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { categoryId } = req.params;
        
        // Always use current month
        const currentMonth = dayjs();
        const startOfMonth = currentMonth.startOf('month').toDate();
        const endOfMonth = currentMonth.endOf('month').toDate();

        // Execute all queries in parallel
        const [parentCategory, assetItems, subcategories] = await Promise.all([
            // Find the parent category by ID
            AssetLiabilityCategory.findOne({
                _id: categoryId,
                type: 'ASSET',
                parentId: null,
            }).lean(),
            // Get all asset items for the month
            AssetLiabilityItem.find({
                userId,
                lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
            })
                .populate('categoryId')
                .lean(),
            // Get subcategories (will be filtered after category check)
            AssetLiabilityCategory.find({
                type: 'ASSET',
                parentId: { $ne: null },
            }).lean(),
        ]);

        if (!parentCategory) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Asset category not found',
                data: {},
            });
        }

        // Filter subcategories for this parent category
        const filteredSubcategories = subcategories.filter(
            (sub: any) => sub.parentId?.toString() === parentCategory._id.toString()
        );

        // Filter only assets
        const assets = assetItems.filter((item: any) => item.categoryId?.type === 'ASSET');

        // Calculate category total from all subcategories
        let categoryTotal = 0;

        // Build subcategories response
        const subcategoriesData = filteredSubcategories.map((subcategory: any) => {
            const subcategoryItems = assets.filter(
                (item: any) => item.categoryId._id.toString() === subcategory._id.toString()
            );

            const subcategoryTotal = subcategoryItems.reduce(
                (sum: number, item: any) => sum + (item.value || 0),
                0
            );
            categoryTotal += subcategoryTotal;

            return {
                subcategoryId: subcategory._id,
                subcategoryName: subcategory.name,
                amount: Math.round(subcategoryTotal * 100) / 100,
                percentage: 0, // Will be calculated after categoryTotal is known
            };
        });

        // Update percentages based on category total
        subcategoriesData.forEach((sub) => {
            sub.percentage = calculatePercentage(sub.amount, categoryTotal);
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Asset subcategories fetched successfully',
            data: {
                categoryId: parentCategory._id,
                categoryName: parentCategory.name,
                categoryTotal: Math.round(categoryTotal * 100) / 100,
                subcategories: subcategoriesData,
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

export const fetchAssetSubcategoryItems = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { categoryId, subCategoryId } = req.params;
        
        const currentMonth = dayjs();
        const startOfMonth = currentMonth.startOf('month').toDate();
        const endOfMonth = currentMonth.endOf('month').toDate();

        // Execute category queries in parallel
        const [parentCategory, subCategory] = await Promise.all([
            // Find the parent category by ID
            AssetLiabilityCategory.findOne({
                _id: categoryId,
                type: 'ASSET',
                parentId: null,
            }).lean(),
            // Find the subcategory by ID
            AssetLiabilityCategory.findById(subCategoryId).lean(),
        ]);

        if (!parentCategory) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Asset category not found',
                data: {},
            });
        }

        // Validate subcategory
        if (!subCategory || subCategory.type !== 'ASSET' || subCategory.parentId?.toString() !== parentCategory._id.toString()) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Asset subcategory not found',
                data: {},
            });
        }

        // Get all items for this subcategory in current month
        const items = await AssetLiabilityItem.find({
            userId,
            categoryId: subCategory._id,
            lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
        }).lean();

        // Calculate total
        const total = items.reduce((sum, item) => sum + (item.value || 0), 0);

        // Format items response
        const itemsData = items.map((item) => ({
            itemId: item._id,
            name: item.name,
            value: item.value || 0,
        }));

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Asset subcategory items fetched successfully',
            data: {
                categoryId: parentCategory._id,
                categoryName: parentCategory.name,
                subCategoryId: subCategory._id,
                subCategoryName: subCategory.name,
                items: itemsData,
                total: Math.round(total * 100) / 100,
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

export const updateAsset = async (req: any, res: Response) => {
    try {
        const { itemId } = req.params;
        const { name, value } = req.body;
        const userId = req.user._id;

        const assetItem = await AssetLiabilityItem.findOne({
            _id: itemId,
            userId,
        });

        if (!assetItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Asset item not found',
                data: {},
            });
        }

        // Update fields
        if (name !== undefined) assetItem.name = name;
        if (value !== undefined) {
            assetItem.value = value;
            assetItem.lastUpdated = new Date();
        }

        // Save item and create history entry in parallel
        const savePromises: any[] = [assetItem.save()];
        
        if (value !== undefined) {
            const historyEntry = new AssetLiabilityHistory({
                itemId: assetItem._id,
                value,
                date: new Date(),
            });
            savePromises.push(historyEntry.save());
        }

        await Promise.all(savePromises);

        // Recalculate net worth
        await recalculateNetWorth(userId, new Date());

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.assetUpdated,
            details: {
                itemId: assetItem._id,
                name: assetItem.name,
                value: assetItem.value,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Asset updated successfully',
            data: {
                item: assetItem,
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

export const deleteAsset = async (req: any, res: Response) => {
    try {
        const { itemId } = req.params;
        const userId = req.user._id;

        const assetItem = await AssetLiabilityItem.findOneAndDelete({
            _id: itemId,
            userId,
        });

        if (!assetItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Asset item not found',
                data: {},
            });
        }

        // Delete history entries and recalculate net worth in parallel
        await Promise.all([
            AssetLiabilityHistory.deleteMany({ itemId: assetItem._id }),
            recalculateNetWorth(userId, new Date()),
        ]);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.assetDeleted,
            details: {
                itemId: assetItem._id,
                name: assetItem.name,
                value: assetItem.value,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Asset deleted successfully',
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

// ==================== LIABILITY APIS ====================

export const addLiabilities = async (req: any, res: Response) => {
    try {
        const { subCategoryId, items } = req.body;
        const userId = req.user._id;

        const createdItems = [];
        const now = new Date();

        // Create all items in parallel
        const itemCreationPromises = items.map(async (item: any) => {
            const liabilityItem = new AssetLiabilityItem({
                userId,
                categoryId: subCategoryId,
                name: item.name,
                value: item.value,
                lastUpdated: now,
            });
            await liabilityItem.save();

            // Create history entry
            const historyEntry = new AssetLiabilityHistory({
                itemId: liabilityItem._id,
                value: item.value,
                date: now,
            });
            await historyEntry.save();

            return liabilityItem;
        });

        const createdLiabilities = await Promise.all(itemCreationPromises);
        createdItems.push(...createdLiabilities);

        // Recalculate net worth
        await recalculateNetWorth(userId, now);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.liabilitiesAdded,
            details: {
                itemsCount: items.length,
                subCategoryId,
                items: createdItems.map((item) => ({
                    id: item._id,
                    name: item.name,
                    value: item.value,
                })),
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 201,
            success: true,
            message: 'Liabilities added successfully',
            data: {
                items: createdItems,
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

export const fetchLiabilities = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { categoryId } = req.params;
        
        // Always use current month
        const currentMonth = dayjs();
        const startOfMonth = currentMonth.startOf('month').toDate();
        const endOfMonth = currentMonth.endOf('month').toDate();

        // Execute all queries in parallel
        const [parentCategory, liabilityItems, subcategories] = await Promise.all([
            // Find the parent category by ID
            AssetLiabilityCategory.findById(categoryId).lean(),
            // Get all liability items for the month
            AssetLiabilityItem.find({
                userId,
                lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
            })
                .populate('categoryId')
                .lean(),
            // Get subcategories (will be filtered after category check)
            AssetLiabilityCategory.find({
                type: 'LIABILITY',
                parentId: { $ne: null },
            }).lean(),
        ]);

        if (!parentCategory) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Liability category not found',
                data: {},
            });
        }

        // Filter subcategories for this parent category
        const filteredSubcategories = subcategories.filter(
            (sub: any) => sub.parentId?.toString() === parentCategory._id.toString()
        );

        // Filter only liabilities
        const liabilities = liabilityItems.filter(
            (item: any) => item.categoryId?.type === 'LIABILITY'
        );

        // Calculate category total from all subcategories
        let categoryTotal = 0;

        // Build subcategories response
        const subcategoriesData = filteredSubcategories.map((subcategory: any) => {
            const subcategoryItems = liabilities.filter(
                (item: any) => item.categoryId._id.toString() === subcategory._id.toString()
            );

            const subcategoryTotal = subcategoryItems.reduce(
                (sum: number, item: any) => sum + (item.value || 0),
                0
            );
            categoryTotal += subcategoryTotal;

            return {
                subcategoryId: subcategory._id,
                subcategoryName: subcategory.name,
                amount: Math.round(subcategoryTotal * 100) / 100,
                percentage: 0, // Will be calculated after categoryTotal is known
            };
        });

        // Update percentages based on category total
        subcategoriesData.forEach((sub) => {
            sub.percentage = calculatePercentage(sub.amount, categoryTotal);
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Liability subcategories fetched successfully',
            data: {
                categoryId: parentCategory._id,
                categoryName: parentCategory.name,
                categoryTotal: Math.round(categoryTotal * 100) / 100,
                subcategories: subcategoriesData,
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

export const fetchLiabilitySubcategoryItems = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { categoryId, subCategoryId } = req.params;
        
        const currentMonth = dayjs();
        const startOfMonth = currentMonth.startOf('month').toDate();
        const endOfMonth = currentMonth.endOf('month').toDate();

        // Execute category queries in parallel
        const [parentCategory, subCategory] = await Promise.all([
            // Find the parent category by ID
            AssetLiabilityCategory.findOne({
                _id: categoryId,
                type: 'LIABILITY',
                parentId: null,
            }).lean(),
            // Find the subcategory by ID
            AssetLiabilityCategory.findById(subCategoryId).lean(),
        ]);

        if (!parentCategory) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Liability category not found',
                data: {},
            });
        }

        // Validate subcategory
        if (!subCategory || subCategory.type !== 'LIABILITY' || subCategory.parentId?.toString() !== parentCategory._id.toString()) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Liability subcategory not found',
                data: {},
            });
        }

        // Get all items for this subcategory in current month
        const items = await AssetLiabilityItem.find({
            userId,
            categoryId: subCategory._id,
            lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
        }).lean();

        // Calculate total
        const total = items.reduce((sum, item) => sum + (item.value || 0), 0);

        // Format items response
        const itemsData = items.map((item) => ({
            itemId: item._id,
            name: item.name,
            value: item.value || 0,
        }));

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Liability subcategory items fetched successfully',
            data: {
                categoryId: parentCategory._id,
                categoryName: parentCategory.name,
                subCategoryId: subCategory._id,
                subCategoryName: subCategory.name,
                items: itemsData,
                total: Math.round(total * 100) / 100,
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

export const updateLiability = async (req: any, res: Response) => {
    try {
        const { itemId } = req.params;
        const { name, value } = req.body;
        const userId = req.user._id;

        const liabilityItem = await AssetLiabilityItem.findOne({
            _id: itemId,
            userId,
        });

        if (!liabilityItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Liability item not found',
                data: {},
            });
        }

        // Update fields
        if (name !== undefined) liabilityItem.name = name;
        if (value !== undefined) {
            liabilityItem.value = value;
            liabilityItem.lastUpdated = new Date();
        }

        // Save item and create history entry in parallel
        const savePromises: any[] = [liabilityItem.save()];
        
        if (value !== undefined) {
            const historyEntry = new AssetLiabilityHistory({
                itemId: liabilityItem._id,
                value,
                date: new Date(),
            });
            savePromises.push(historyEntry.save());
        }

        await Promise.all(savePromises);

        // Recalculate net worth
        await recalculateNetWorth(userId, new Date());

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.liabilityUpdated,
            details: {
                itemId: liabilityItem._id,
                name: liabilityItem.name,
                value: liabilityItem.value,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Liability updated successfully',
            data: {
                item: liabilityItem,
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

export const deleteLiability = async (req: any, res: Response) => {
    try {
        const { itemId } = req.params;
        const userId = req.user._id;

        const liabilityItem = await AssetLiabilityItem.findOneAndDelete({
            _id: itemId,
            userId,
        });

        if (!liabilityItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Liability item not found',
                data: {},
            });
        }

        // Delete history entries and recalculate net worth in parallel
        await Promise.all([
            AssetLiabilityHistory.deleteMany({ itemId: liabilityItem._id }),
            recalculateNetWorth(userId, new Date()),
        ]);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.liabilityDeleted,
            details: {
                itemId: liabilityItem._id,
                name: liabilityItem.name,
                value: liabilityItem.value,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Liability deleted successfully',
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

// ==================== COMPREHENSIVE NET WORTH STATEMENT API ====================

export const fetchNetWorthStatement = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const currentMonth = dayjs();

        // Calculate date ranges for queries
        const startDate = currentMonth.subtract(11, 'month').startOf('month').toDate();
        const currentMonthStart = currentMonth.startOf('month').toDate();
        const currentMonthEnd = currentMonth.endOf('month').toDate();
        const previousMonthStart = currentMonth.subtract(1, 'month').startOf('month').toDate();
        const previousMonthEnd = currentMonth.subtract(1, 'month').endOf('month').toDate();

        // Execute all queries in parallel for optimal performance
        const [
            currentSnapshot,
            previousSnapshot,
            historicalSnapshots,
            currentMonthItems,
            assetParentCategories,
            liabilityParentCategories,
            allSubcategories,
        ] = await Promise.all([
            // Current month snapshot
            NetWorthSnapshot.findOne({
                userId,
                date: { $gte: currentMonthStart, $lte: currentMonthEnd },
            }).lean(),
            // Previous month snapshot
            NetWorthSnapshot.findOne({
                userId,
                date: { $gte: previousMonthStart, $lte: previousMonthEnd },
            }).lean(),
            // Last 12 months snapshots
            NetWorthSnapshot.find({
                userId,
                date: { $gte: startDate },
            })
                .sort({ date: 1 })
                .lean(),
            // Current month items for category breakdown
            AssetLiabilityItem.find({
                userId,
                lastUpdated: { $gte: currentMonthStart, $lte: currentMonthEnd },
            })
                .populate('categoryId')
                .lean(),
            // Asset parent categories
            AssetLiabilityCategory.find({
                type: 'ASSET',
                parentId: null,
            }).lean(),
            // Liability parent categories
            AssetLiabilityCategory.find({
                type: 'LIABILITY',
                parentId: null,
            }).lean(),
            // All subcategories (both asset and liability)
            AssetLiabilityCategory.find({
                parentId: { $ne: null },
            }).lean(),
        ]);

        // Process current and previous values
        const current = currentSnapshot || {
            netWorth: 0,
            totalAssets: 0,
            totalLiabilities: 0,
        };

        const previous = previousSnapshot || {
            netWorth: 0,
            totalAssets: 0,
            totalLiabilities: 0,
        };

        // Separate assets and liabilities from current month items
        const currentAssets = currentMonthItems.filter((item: any) => item.categoryId?.type === 'ASSET');
        const currentLiabilities = currentMonthItems.filter((item: any) => item.categoryId?.type === 'LIABILITY');

        // Create a map of subcategories for faster lookup
        const subcategoryMap = new Map();
        allSubcategories.forEach((sub: any) => {
            subcategoryMap.set(sub._id.toString(), sub);
        });

        // Build asset category percentages with parallel processing
        const assetCategoryData = assetParentCategories.map((parent: any) => {
            // Get all subcategories for this parent
            const parentSubcategories = allSubcategories.filter(
                (sub: any) => sub.parentId?.toString() === parent._id.toString()
            );

            // Calculate total for this category
            let categoryTotal = 0;
            parentSubcategories.forEach((sub: any) => {
                const subcategoryItems = currentAssets.filter(
                    (item: any) => item.categoryId._id.toString() === sub._id.toString()
                );
                const subcategoryTotal = subcategoryItems.reduce(
                    (sum: number, item: any) => sum + (item.value || 0),
                    0
                );
                categoryTotal += subcategoryTotal;
            });

            return {
                categoryId: parent._id,
                categoryName: parent.name,
                amount: Math.round(categoryTotal * 100) / 100,
                percentage: calculatePercentage(categoryTotal, current.totalAssets),
            };
        });

        // Build liability category percentages with parallel processing
        const liabilityCategoryData = liabilityParentCategories.map((parent: any) => {
            // Get all subcategories for this parent
            const parentSubcategories = allSubcategories.filter(
                (sub: any) => sub.parentId?.toString() === parent._id.toString()
            );

            // Calculate total for this category
            let categoryTotal = 0;
            parentSubcategories.forEach((sub: any) => {
                const subcategoryItems = currentLiabilities.filter(
                    (item: any) => item.categoryId._id.toString() === sub._id.toString()
                );
                const subcategoryTotal = subcategoryItems.reduce(
                    (sum: number, item: any) => sum + (item.value || 0),
                    0
                );
                categoryTotal += subcategoryTotal;
            });

            return {
                categoryId: parent._id,
                categoryName: parent.name,
                amount: Math.round(categoryTotal * 100) / 100,
                percentage: calculatePercentage(categoryTotal, current.totalLiabilities),
            };
        });

        // Format historical data for last 12 months
        // Create a map of existing snapshots
        const snapshotMap = new Map();
        historicalSnapshots.forEach((snapshot) => {
            const month = dayjs(snapshot.date).format('YYYY-MM');
            snapshotMap.set(month, snapshot);
        });

        // Generate all 12 months ensuring each month is present
        const netWorthByMonth = [];
        const assetsByMonth = [];
        const liabilitiesByMonth = [];

        for (let i = 11; i >= 0; i--) {
            const monthDate = currentMonth.subtract(i, 'month');
            const monthKey = monthDate.format('YYYY-MM');
            const monthInitial = monthDate.format('MMM').charAt(0).toUpperCase();
            const snapshot = snapshotMap.get(monthKey);

            netWorthByMonth.push({
                month: monthInitial,
                amount: snapshot ? Math.round(snapshot.netWorth * 100) / 100 : 0,
            });

            assetsByMonth.push({
                month: monthInitial,
                amount: snapshot ? Math.round(snapshot.totalAssets * 100) / 100 : 0,
            });

            liabilitiesByMonth.push({
                month: monthInitial,
                amount: snapshot ? Math.round(snapshot.totalLiabilities * 100) / 100 : 0,
            });
        }

        // Build comprehensive response
        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Net worth statement fetched successfully',
            data: {
                currentMonth: currentMonth.format('YYYY-MM'),
                current: {
                    assets: Math.round(current.totalAssets * 100) / 100,
                    liabilities: Math.round(current.totalLiabilities * 100) / 100,
                    netWorth: Math.round(current.netWorth * 100) / 100,
                },
                changeFromLastMonth: {
                    assets: calculateChange(current.totalAssets, previous.totalAssets),
                    liabilities: calculateChange(current.totalLiabilities, previous.totalLiabilities),
                    netWorth: calculateChange(current.netWorth, previous.netWorth),
                },
                netWorthByMonth,
                assetCategoryBreakdown: assetCategoryData,
                liabilityCategoryBreakdown: liabilityCategoryData,
                assetsByMonth,
                liabilitiesByMonth,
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

// ==================== NET WORTH OVERVIEW API ====================

export const fetchNetWorthOverview = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const currentMonth = dayjs();

        const currentMonthStart = currentMonth.startOf('month').toDate();
        const currentMonthEnd = currentMonth.endOf('month').toDate();
        const previousMonthStart = currentMonth.subtract(1, 'month').startOf('month').toDate();
        const previousMonthEnd = currentMonth.subtract(1, 'month').endOf('month').toDate();

        // Execute queries in parallel for optimal performance
        const [currentSnapshot, previousSnapshot] = await Promise.all([
            // Current month snapshot
            NetWorthSnapshot.findOne({
                userId,
                date: { $gte: currentMonthStart, $lte: currentMonthEnd },
            }).lean(),
            // Previous month snapshot
            NetWorthSnapshot.findOne({
                userId,
                date: { $gte: previousMonthStart, $lte: previousMonthEnd },
            }).lean(),
        ]);

        // Process current and previous values
        const current = currentSnapshot || {
            netWorth: 0,
            totalAssets: 0,
            totalLiabilities: 0,
        };

        const previous = previousSnapshot || {
            netWorth: 0,
            totalAssets: 0,
            totalLiabilities: 0,
        };

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Net worth overview fetched successfully',
            data: {
                currentMonth: currentMonth.format('YYYY-MM'),
                current: {
                    assets: Math.round(current.totalAssets * 100) / 100,
                    liabilities: Math.round(current.totalLiabilities * 100) / 100,
                    netWorth: Math.round(current.netWorth * 100) / 100,
                },
                changeFromLastMonth: {
                    assets: calculateChange(current.totalAssets, previous.totalAssets),
                    liabilities: calculateChange(current.totalLiabilities, previous.totalLiabilities),
                    netWorth: calculateChange(current.netWorth, previous.netWorth),
                },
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

// ==================== BUDGETING HELPER FUNCTIONS ====================

const getOrCreateMonthlyBudget = async (userId: any, month: number, year: number) => {
    let budget = await MonthlyBudget.findOne({ userId, month, year }).lean();

    if (!budget) {
        const newBudget = new MonthlyBudget({
            userId,
            month,
            year,
            totalIncomeGoal: 0,
            totalIncomeActual: 0,
            totalExpenseGoal: 0,
            totalExpenseActual: 0,
        });
        await newBudget.save();
        budget = newBudget.toObject() as any;
    }

    return budget;
};

const recalculateBudgetTotals = async (budgetId: any) => {
    // Get all line items for this budget
    const lineItems = await BudgetLineItem.find({ budgetId }).populate('categoryId').lean();

    let totalExpenseGoal = 0;
    let totalExpenseActual = 0;
    let totalIncomeGoal = 0;
    let totalIncomeActual = 0;

    lineItems.forEach((item: any) => {
        if (item.categoryId?.type === 'EXPENSE') {
            totalExpenseGoal += item.goalAmount || 0;
            totalExpenseActual += item.actualAmount || 0;
        } else if (item.categoryId?.type === 'INCOME') {
            totalIncomeGoal += item.goalAmount || 0;
            totalIncomeActual += item.actualAmount || 0;
        }
    });

    // Update the budget
    await MonthlyBudget.findByIdAndUpdate(budgetId, {
        totalExpenseGoal,
        totalExpenseActual,
        totalIncomeGoal,
        totalIncomeActual,
    });
};

// ==================== BUDGETING APIS ====================

export const fetchBudgetingOverview = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const currentMonth = dayjs();
        const month = currentMonth.month() + 1; // dayjs months are 0-indexed
        const year = currentMonth.year();

        // Calculate date ranges
        const previousMonth = currentMonth.subtract(1, 'month');
        const prevMonth = previousMonth.month() + 1;
        const prevYear = previousMonth.year();

        const startDate = currentMonth.subtract(11, 'month');

        // Execute queries in parallel
        const [currentBudget, previousBudget, historicalBudgets, allCategories] = await Promise.all([
            MonthlyBudget.findOne({ userId, month, year }).lean(),
            MonthlyBudget.findOne({ userId, month: prevMonth, year: prevYear }).lean(),
            MonthlyBudget.find({
                userId,
                $or: Array.from({ length: 12 }, (_, i) => {
                    const m = currentMonth.subtract(i, 'month');
                    return { year: m.year(), month: m.month() + 1 };
                }),
            })
                .sort({ year: 1, month: 1 })
                .lean(),
            BudgetCategory.find({ type: 'EXPENSE' }).lean(),
        ]);

        // Process current and previous budgets
        const current = currentBudget || {
            totalExpenseActual: 0,
            totalExpenseGoal: 0,
            totalIncomeActual: 0,
        };

        const previous = previousBudget || {
            totalExpenseActual: 0,
            totalIncomeActual: 0,
        };

        // Get line items for current month to calculate category breakdown
        let currentBudgetId = currentBudget?._id;
        if (!currentBudgetId) {
            const newBudget = await getOrCreateMonthlyBudget(userId, month, year);
            currentBudgetId = newBudget?._id;
        }

        const lineItems = await BudgetLineItem.find({ budgetId: currentBudgetId })
            .populate('categoryId')
            .lean();

        // Build category breakdown
        const categoryBreakdown = allCategories.map((category: any) => {
            const categoryItems = lineItems.filter(
                (item: any) => item.categoryId?._id.toString() === category._id.toString()
            );

            const categoryTotal = categoryItems.reduce(
                (sum: number, item: any) => sum + (item.actualAmount || 0),
                0
            );

            return {
                categoryId: category._id,
                categoryName: category.name,
                amount: Math.round(categoryTotal * 100) / 100,
                percentage: calculatePercentage(categoryTotal, current.totalExpenseActual || 0),
            };
        });

        // Create historical budget map
        const budgetMap = new Map();
        historicalBudgets.forEach((budget: any) => {
            const key = `${budget.year}-${String(budget.month).padStart(2, '0')}`;
            budgetMap.set(key, budget);
        });

        // Generate all 12 months for budgetByMonth
        const budgetByMonth = [];
        for (let i = 11; i >= 0; i--) {
            const monthDate = currentMonth.subtract(i, 'month');
            const monthKey = monthDate.format('YYYY-MM');
            const monthInitial = monthDate.format('MMM').charAt(0).toUpperCase();
            const budget = budgetMap.get(monthKey);

            budgetByMonth.push({
                month: monthInitial,
                amount: budget ? Math.round(budget.totalExpenseActual * 100) / 100 : 0,
            });
        }

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Budget overview fetched successfully',
            data: {
                currentMonth: currentMonth.format('YYYY-MM'),
                actual: Math.round((current.totalExpenseActual || 0) * 100) / 100,
                goal: Math.round((current.totalExpenseGoal || 0) * 100) / 100,
                income: Math.round((current.totalIncomeActual || 0) * 100) / 100,
                changeFromLastMonth: {
                    actual: calculateChange(current.totalExpenseActual || 0, previous.totalExpenseActual || 0),
                    income: calculateChange(current.totalIncomeActual || 0, previous.totalIncomeActual || 0),
                },
                budgetByMonth,
                categoryBreakdown,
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

export const fetchBudgetCategoryItems = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { categoryId } = req.params;

        const currentMonth = dayjs();
        const month = currentMonth.month() + 1;
        const year = currentMonth.year();

        // Calculate date ranges
        const previousMonth = currentMonth.subtract(1, 'month');
        const prevMonth = previousMonth.month() + 1;
        const prevYear = previousMonth.year();

        // Find the category by ID
        const category = await BudgetCategory.findById(categoryId).lean();

        if (!category) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Budget category not found',
                data: {},
            });
        }

        // Execute queries in parallel
        const [currentBudget, previousBudget, historicalBudgets] = await Promise.all([
            getOrCreateMonthlyBudget(userId, month, year),
            MonthlyBudget.findOne({ userId, month: prevMonth, year: prevYear }).lean(),
            MonthlyBudget.find({
                userId,
                $or: Array.from({ length: 12 }, (_, i) => {
                    const m = currentMonth.subtract(i, 'month');
                    return { year: m.year(), month: m.month() + 1 };
                }),
            }).lean(),
        ]);

        // Get budgetIds for historical line items query
        const budgetIds = historicalBudgets.map((b: any) => b._id);
        if (currentBudget?._id && !budgetIds.includes(currentBudget._id)) {
            budgetIds.push(currentBudget._id);
        }
        if (previousBudget?._id && !budgetIds.includes(previousBudget._id)) {
            budgetIds.push(previousBudget._id);
        }

        // Fetch all line items for this category across all relevant budgets in parallel
        const allLineItems = await BudgetLineItem.find({
            budgetId: { $in: budgetIds },
            categoryId: category._id,
        }).lean();

        // Current month line items
        const currentLineItems = allLineItems.filter(
            (item: any) => item.budgetId.toString() === currentBudget?._id.toString()
        );

        // Previous month line items
        const previousLineItems = previousBudget
            ? allLineItems.filter(
                  (item: any) => item.budgetId.toString() === previousBudget._id.toString()
              )
            : [];

        // Calculate current month totals
        const currentAmount = currentLineItems.reduce(
            (sum: number, item: any) => sum + (item.actualAmount || 0),
            0
        );
        const currentGoal = currentLineItems.reduce(
            (sum: number, item: any) => sum + (item.goalAmount || 0),
            0
        );

        // Calculate previous month total
        const previousAmount = previousLineItems.reduce(
            (sum: number, item: any) => sum + (item.actualAmount || 0),
            0
        );

        // Calculate change from last month
        const changeFromLastMonth = calculateChange(currentAmount, previousAmount);

        // Build items response
        const items = currentLineItems.map((item: any) => ({
            itemId: item._id,
            name: item.name,
            actual: item.actualAmount || 0,
            goal: item.goalAmount || 0,
        }));

        // Create budget map for historical data
        const budgetMap = new Map();
        historicalBudgets.forEach((budget: any) => {
            const key = `${budget.year}-${String(budget.month).padStart(2, '0')}`;
            budgetMap.set(key, budget._id);
        });

        // Generate 12-month historical data
        const actualByMonth = [];
        const goalByMonth = [];

        for (let i = 11; i >= 0; i--) {
            const monthDate = currentMonth.subtract(i, 'month');
            const monthKey = monthDate.format('YYYY-MM');
            const monthInitial = monthDate.format('MMM').charAt(0).toUpperCase();
            const budgetId = budgetMap.get(monthKey);

            let monthActual = 0;
            let monthGoal = 0;

            if (budgetId) {
                const monthLineItems = allLineItems.filter(
                    (item: any) => item.budgetId.toString() === budgetId.toString()
                );
                monthActual = monthLineItems.reduce(
                    (sum: number, item: any) => sum + (item.actualAmount || 0),
                    0
                );
                monthGoal = monthLineItems.reduce(
                    (sum: number, item: any) => sum + (item.goalAmount || 0),
                    0
                );
            }

            actualByMonth.push({
                month: monthInitial,
                amount: Math.round(monthActual * 100) / 100,
            });

            goalByMonth.push({
                month: monthInitial,
                amount: Math.round(monthGoal * 100) / 100,
            });
        }

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Budget category items fetched successfully',
            data: {
                categoryId: category._id,
                categoryName: category.name,
                amount: Math.round(currentAmount * 100) / 100,
                changeFromLastMonth: {
                    percentage: changeFromLastMonth.percentage,
                },
                items,
                actualByMonth,
                goalByMonth,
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

export const addBudgetItems = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { categoryId, items } = req.body;

        const currentMonth = dayjs();
        const month = currentMonth.month() + 1;
        const year = currentMonth.year();

        // Find the category by ID
        const category = await BudgetCategory.findById(categoryId).lean();

        if (!category) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Budget category not found',
                data: {},
            });
        }

        // Get or create current month budget
        const budget = await getOrCreateMonthlyBudget(userId, month, year);

        const now = new Date();

        // Create all items in parallel
        const itemCreationPromises = items.map(async (item: any) => {
            const lineItem = new BudgetLineItem({
                budgetId: budget?._id,
                categoryId: category._id,
                name: item.name,
                goalAmount: item.goal || 0,
                actualAmount: item.actual || 0,
                lastUpdated: now,
            });
            await lineItem.save();
            return lineItem;
        });

        const createdItems = await Promise.all(itemCreationPromises);

        // Recalculate budget totals
        await recalculateBudgetTotals(budget?._id);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.budgetItemsAdded,
            details: {
                itemsCount: items.length,
                categoryId: category._id,
                categoryName: category.name,
                items: createdItems.map((item) => ({
                    id: item._id,
                    name: item.name,
                    goal: item.goalAmount,
                    actual: item.actualAmount,
                })),
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 201,
            success: true,
            message: 'Budget items added successfully',
            data: {
                items: createdItems.map((item) => ({
                    itemId: item._id,
                    name: item.name,
                    actual: item.actualAmount,
                    goal: item.goalAmount,
                })),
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

export const updateBudgetItem = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { itemId } = req.params;
        const { name, goal, actual } = req.body;

        // Find the budget item
        const lineItem = await BudgetLineItem.findById(itemId).populate('budgetId');

        if (!lineItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Budget item not found',
                data: {},
            });
        }

        // Verify ownership
        if ((lineItem.budgetId as any).userId.toString() !== userId.toString()) {
            return sendResponse(res, {
                statusCode: 403,
                success: false,
                message: 'Unauthorized to update this budget item',
                data: {},
            });
        }

        // Update fields
        if (name !== undefined) lineItem.name = name;
        if (goal !== undefined) lineItem.goalAmount = goal;
        if (actual !== undefined) lineItem.actualAmount = actual;
        lineItem.lastUpdated = new Date();

        // Save item and recalculate totals in parallel
        await Promise.all([
            lineItem.save(),
            recalculateBudgetTotals(lineItem.budgetId),
        ]);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.budgetItemUpdated,
            details: {
                itemId: lineItem._id,
                name: lineItem.name,
                goal: lineItem.goalAmount,
                actual: lineItem.actualAmount,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Budget item updated successfully',
            data: {
                itemId: lineItem._id,
                name: lineItem.name,
                actual: lineItem.actualAmount,
                goal: lineItem.goalAmount,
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

export const deleteBudgetItem = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const { itemId } = req.params;

        // Find and delete the budget item
        const lineItem = await BudgetLineItem.findById(itemId).populate('budgetId');

        if (!lineItem) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Budget item not found',
                data: {},
            });
        }

        // Verify ownership
        if ((lineItem.budgetId as any).userId.toString() !== userId.toString()) {
            return sendResponse(res, {
                statusCode: 403,
                success: false,
                message: 'Unauthorized to delete this budget item',
                data: {},
            });
        }

        const budgetId = lineItem.budgetId;
        
        // Delete item and recalculate totals in parallel
        await Promise.all([
            BudgetLineItem.findByIdAndDelete(itemId),
            recalculateBudgetTotals(budgetId),
        ]);

        // Save action log
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.budgetItemDeleted,
            details: {
                itemId,
                name: lineItem.name,
                goal: lineItem.goalAmount,
                actual: lineItem.actualAmount,
            },
            userId,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Budget item deleted successfully',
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
