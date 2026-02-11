import { Response } from 'express';
import { isValidObjectId } from 'mongoose';
import dayjs from 'dayjs';

import AssetLiabilityCategory from '../../models/assetLiabilityCategory.js';
import AssetLiabilityItem from '../../models/assetLiabilityItem.js';
import AssetLiabilityHistory from '../../models/assetLiabilityHistory.js';
import NetWorthSnapshot from '../../models/netWorthSnapshot.js';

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

// ==================== CATEGORY APIS ====================

export const fetchCategories = async (req: any, res: Response) => {
    try {
        // Optimized: Fetch only required fields and use indexed queries
        const [assetParents, liabilityParents, assetSubs, liabilitySubs] = await Promise.all([
            AssetLiabilityCategory.find(
                { type: 'ASSET', parentId: null },
                { name: 1 }
            ).lean(),
            AssetLiabilityCategory.find(
                { type: 'LIABILITY', parentId: null },
                { name: 1 }
            ).lean(),
            AssetLiabilityCategory.find(
                { type: 'ASSET', parentId: { $ne: null } },
                { name: 1, parentId: 1 }
            ).lean(),
            AssetLiabilityCategory.find(
                { type: 'LIABILITY', parentId: { $ne: null } },
                { name: 1, parentId: 1 }
            ).lean(),
        ]);

        // Build asset tree
        const assets = assetParents.map((parent) => ({
            id: parent._id,
            name: parent.name,
            subcategories: assetSubs
                .filter((sub) => sub.parentId?.toString() === parent._id.toString())
                .map((sub) => ({
                    id: sub._id,
                    name: sub.name,
                })),
        }));

        // Build liability tree
        const liabilities = liabilityParents.map((parent) => ({
            id: parent._id,
            name: parent.name,
            subcategories: liabilitySubs
                .filter((sub) => sub.parentId?.toString() === parent._id.toString())
                .map((sub) => ({
                    id: sub._id,
                    name: sub.name,
                })),
        }));

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Categories fetched successfully',
            data: {
                assets,
                liabilities,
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

// ==================== ASSET APIS ====================

export const addAssets = async (req: any, res: Response) => {
    try {
        const { subCategoryId, items } = req.body;
        const userId = req.user._id;

        const createdItems = [];
        const now = new Date();

        for (const item of items) {
            // Create asset item
            const assetItem = new AssetLiabilityItem({
                userId,
                categoryId: subCategoryId,
                name: item.name,
                value: item.value,
                lastUpdated: now,
            });
            await assetItem.save();
            createdItems.push(assetItem);

            // Create history entry
            const historyEntry = new AssetLiabilityHistory({
                itemId: assetItem._id,
                value: item.value,
                date: now,
            });
            await historyEntry.save();
        }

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
        // Default to current month if no month provided
        const monthString = req.query.month || dayjs().format('YYYY-MM');
        const { startOfMonth, endOfMonth } = getMonthRange(monthString);

        // Get all asset items for the month
        const assetItems = await AssetLiabilityItem.find({
            userId,
            lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
        })
            .populate('categoryId')
            .lean();

        // Filter only assets
        const assets = assetItems.filter((item: any) => item.categoryId?.type === 'ASSET');

        // Calculate total assets
        const totalAssets = assets.reduce((sum, item: any) => sum + (item.value || 0), 0);

        // Get previous month data for comparison
        const previousMonth = dayjs(monthString).subtract(1, 'month');
        const previousSnapshot = await NetWorthSnapshot.findOne({
            userId,
            date: {
                $gte: previousMonth.startOf('month').toDate(),
                $lte: previousMonth.endOf('month').toDate(),
            },
        }).lean();

        const changeFromLastMonth = previousSnapshot
            ? calculateChange(totalAssets, previousSnapshot.totalAssets)
            : { amount: 0, percentage: 0 };

        // Get all parent categories (assets only)
        const parentCategories = await AssetLiabilityCategory.find({
            type: 'ASSET',
            parentId: null,
        }).lean();

        // Build response with hierarchical structure
        const categories = await Promise.all(
            parentCategories.map(async (parent: any) => {
                // Get subcategories
                const subcategories = await AssetLiabilityCategory.find({
                    parentId: parent._id,
                }).lean();

                const categoryItems = [];
                let categoryTotal = 0;

                // Get items for each subcategory
                for (const subcategory of subcategories) {
                    const subcategoryItems = assets.filter(
                        (item: any) => item.categoryId._id.toString() === subcategory._id.toString()
                    );

                    const subcategoryTotal = subcategoryItems.reduce(
                        (sum: number, item: any) => sum + (item.value || 0),
                        0
                    );
                    categoryTotal += subcategoryTotal;

                    if (subcategoryItems.length > 0) {
                        categoryItems.push({
                            subcategoryId: subcategory._id,
                            subcategoryName: subcategory.name,
                            items: subcategoryItems.map((item: any) => ({
                                id: item._id,
                                name: item.name,
                                value: item.value,
                                percentage: calculatePercentage(item.value, subcategoryTotal),
                                lastUpdated: item.lastUpdated,
                            })),
                        });
                    }
                }

                return {
                    id: parent._id,
                    name: parent.name,
                    total: categoryTotal,
                    percentage: calculatePercentage(categoryTotal, totalAssets),
                    subcategories: categoryItems,
                };
            })
        );

        // Filter out empty categories
        const filteredCategories = categories.filter((cat) => cat.total > 0);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Assets fetched successfully',
            data: {
                month: monthString,
                totalAssets,
                changeFromLastMonth,
                categories: filteredCategories,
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

            // Create history entry
            const historyEntry = new AssetLiabilityHistory({
                itemId: assetItem._id,
                value,
                date: new Date(),
            });
            await historyEntry.save();
        }

        await assetItem.save();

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

        // Delete history entries
        await AssetLiabilityHistory.deleteMany({
            itemId: assetItem._id,
        });

        // Recalculate net worth
        await recalculateNetWorth(userId, new Date());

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

        for (const item of items) {
            // Create liability item
            const liabilityItem = new AssetLiabilityItem({
                userId,
                categoryId: subCategoryId,
                name: item.name,
                value: item.value,
                lastUpdated: now,
            });
            await liabilityItem.save();
            createdItems.push(liabilityItem);

            // Create history entry
            const historyEntry = new AssetLiabilityHistory({
                itemId: liabilityItem._id,
                value: item.value,
                date: now,
            });
            await historyEntry.save();
        }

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
        // Default to current month if no month provided
        const monthString = req.query.month || dayjs().format('YYYY-MM');
        const { startOfMonth, endOfMonth } = getMonthRange(monthString);

        // Get all liability items for the month
        const liabilityItems = await AssetLiabilityItem.find({
            userId,
            lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
        })
            .populate('categoryId')
            .lean();

        // Filter only liabilities
        const liabilities = liabilityItems.filter(
            (item: any) => item.categoryId?.type === 'LIABILITY'
        );

        // Calculate total liabilities
        const totalLiabilities = liabilities.reduce(
            (sum, item: any) => sum + (item.value || 0),
            0
        );

        // Get previous month data for comparison
        const previousMonth = dayjs(monthString).subtract(1, 'month');
        const previousSnapshot = await NetWorthSnapshot.findOne({
            userId,
            date: {
                $gte: previousMonth.startOf('month').toDate(),
                $lte: previousMonth.endOf('month').toDate(),
            },
        }).lean();

        const changeFromLastMonth = previousSnapshot
            ? calculateChange(totalLiabilities, previousSnapshot.totalLiabilities)
            : { amount: 0, percentage: 0 };

        // Get all parent categories (liabilities only)
        const parentCategories = await AssetLiabilityCategory.find({
            type: 'LIABILITY',
            parentId: null,
        }).lean();

        // Build response with hierarchical structure
        const categories = await Promise.all(
            parentCategories.map(async (parent: any) => {
                // Get subcategories
                const subcategories = await AssetLiabilityCategory.find({
                    parentId: parent._id,
                }).lean();

                const categoryItems = [];
                let categoryTotal = 0;

                // Get items for each subcategory
                for (const subcategory of subcategories) {
                    const subcategoryItems = liabilities.filter(
                        (item: any) =>
                            item.categoryId._id.toString() === subcategory._id.toString()
                    );

                    const subcategoryTotal = subcategoryItems.reduce(
                        (sum: number, item: any) => sum + (item.value || 0),
                        0
                    );
                    categoryTotal += subcategoryTotal;

                    if (subcategoryItems.length > 0) {
                        categoryItems.push({
                            subcategoryId: subcategory._id,
                            subcategoryName: subcategory.name,
                            items: subcategoryItems.map((item: any) => ({
                                id: item._id,
                                name: item.name,
                                value: item.value,
                                percentage: calculatePercentage(item.value, subcategoryTotal),
                                lastUpdated: item.lastUpdated,
                            })),
                        });
                    }
                }

                return {
                    id: parent._id,
                    name: parent.name,
                    total: categoryTotal,
                    percentage: calculatePercentage(categoryTotal, totalLiabilities),
                    subcategories: categoryItems,
                };
            })
        );

        // Filter out empty categories
        const filteredCategories = categories.filter((cat) => cat.total > 0);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Liabilities fetched successfully',
            data: {
                month: monthString,
                totalLiabilities,
                changeFromLastMonth,
                categories: filteredCategories,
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

            // Create history entry
            const historyEntry = new AssetLiabilityHistory({
                itemId: liabilityItem._id,
                value,
                date: new Date(),
            });
            await historyEntry.save();
        }

        await liabilityItem.save();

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

        // Delete history entries
        await AssetLiabilityHistory.deleteMany({
            itemId: liabilityItem._id,
        });

        // Recalculate net worth
        await recalculateNetWorth(userId, new Date());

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

// ==================== NET WORTH APIS ====================

export const fetchCurrentNetWorth = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const currentMonth = dayjs();

        // Get current month snapshot
        const currentSnapshot = await NetWorthSnapshot.findOne({
            userId,
            date: {
                $gte: currentMonth.startOf('month').toDate(),
                $lte: currentMonth.endOf('month').toDate(),
            },
        }).lean();

        // Get previous month snapshot
        const previousMonth = currentMonth.subtract(1, 'month');
        const previousSnapshot = await NetWorthSnapshot.findOne({
            userId,
            date: {
                $gte: previousMonth.startOf('month').toDate(),
                $lte: previousMonth.endOf('month').toDate(),
            },
        }).lean();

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
            message: 'Net worth fetched successfully',
            data: {
                currentMonth: currentMonth.format('YYYY-MM'),
                netWorth: current.netWorth,
                totalAssets: current.totalAssets,
                totalLiabilities: current.totalLiabilities,
                changeFromLastMonth: {
                    netWorth: calculateChange(current.netWorth, previous.netWorth),
                    assets: calculateChange(current.totalAssets, previous.totalAssets),
                    liabilities: calculateChange(
                        current.totalLiabilities,
                        previous.totalLiabilities
                    ),
                },
                lastMonth: {
                    month: previousMonth.format('YYYY-MM'),
                    netWorth: previous.netWorth,
                    totalAssets: previous.totalAssets,
                    totalLiabilities: previous.totalLiabilities,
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

export const fetchNetWorthHistory = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        const months = parseInt(req.query.months as string) || 6;

        // Get snapshots for last N months
        const startDate = dayjs().subtract(months - 1, 'month').startOf('month').toDate();

        const snapshots = await NetWorthSnapshot.find({
            userId,
            date: { $gte: startDate },
        })
            .sort({ date: 1 })
            .lean();

        const formattedSnapshots = snapshots.map((snapshot) => ({
            month: dayjs(snapshot.date).format('YYYY-MM'),
            netWorth: snapshot.netWorth,
            totalAssets: snapshot.totalAssets,
            totalLiabilities: snapshot.totalLiabilities,
        }));

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Net worth history fetched successfully',
            data: {
                snapshots: formattedSnapshots,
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

// ==================== DASHBOARD API ====================

export const fetchFinancialDashboard = async (req: any, res: Response) => {
    try {
        const userId = req.user._id;
        // Default to current month if no month provided
        const monthString = req.query.month || dayjs().format('YYYY-MM');
        const { startOfMonth, endOfMonth } = getMonthRange(monthString);

        // Get current month snapshot
        const currentSnapshot = await NetWorthSnapshot.findOne({
            userId,
            date: { $gte: startOfMonth, $lte: endOfMonth },
        }).lean();

        // Get previous month snapshot
        const previousMonth = dayjs(monthString).subtract(1, 'month');
        const previousSnapshot = await NetWorthSnapshot.findOne({
            userId,
            date: {
                $gte: previousMonth.startOf('month').toDate(),
                $lte: previousMonth.endOf('month').toDate(),
            },
        }).lean();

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

        // Get asset and liability details
        const allItems = await AssetLiabilityItem.find({
            userId,
            lastUpdated: { $gte: startOfMonth, $lte: endOfMonth },
        })
            .populate('categoryId')
            .lean();

        const assets = allItems.filter((item: any) => item.categoryId?.type === 'ASSET');
        const liabilities = allItems.filter((item: any) => item.categoryId?.type === 'LIABILITY');

        // Build asset categories
        const assetParentCategories = await AssetLiabilityCategory.find({
            type: 'ASSET',
            parentId: null,
        }).lean();

        const assetCategories = await Promise.all(
            assetParentCategories.map(async (parent: any) => {
                const subcategories = await AssetLiabilityCategory.find({
                    parentId: parent._id,
                }).lean();

                const categoryItems = [];
                let categoryTotal = 0;

                for (const subcategory of subcategories) {
                    const subcategoryItems = assets.filter(
                        (item: any) =>
                            item.categoryId._id.toString() === subcategory._id.toString()
                    );

                    const subcategoryTotal = subcategoryItems.reduce(
                        (sum: number, item: any) => sum + (item.value || 0),
                        0
                    );
                    categoryTotal += subcategoryTotal;

                    if (subcategoryItems.length > 0) {
                        categoryItems.push({
                            subcategoryId: subcategory._id,
                            subcategoryName: subcategory.name,
                            items: subcategoryItems.map((item: any) => ({
                                id: item._id,
                                name: item.name,
                                value: item.value,
                                percentage: calculatePercentage(item.value, subcategoryTotal),
                                lastUpdated: item.lastUpdated,
                            })),
                        });
                    }
                }

                return {
                    id: parent._id,
                    name: parent.name,
                    total: categoryTotal,
                    percentage: calculatePercentage(categoryTotal, current.totalAssets),
                    subcategories: categoryItems,
                };
            })
        );

        // Build liability categories
        const liabilityParentCategories = await AssetLiabilityCategory.find({
            type: 'LIABILITY',
            parentId: null,
        }).lean();

        const liabilityCategories = await Promise.all(
            liabilityParentCategories.map(async (parent: any) => {
                const subcategories = await AssetLiabilityCategory.find({
                    parentId: parent._id,
                }).lean();

                const categoryItems = [];
                let categoryTotal = 0;

                for (const subcategory of subcategories) {
                    const subcategoryItems = liabilities.filter(
                        (item: any) =>
                            item.categoryId._id.toString() === subcategory._id.toString()
                    );

                    const subcategoryTotal = subcategoryItems.reduce(
                        (sum: number, item: any) => sum + (item.value || 0),
                        0
                    );
                    categoryTotal += subcategoryTotal;

                    if (subcategoryItems.length > 0) {
                        categoryItems.push({
                            subcategoryId: subcategory._id,
                            subcategoryName: subcategory.name,
                            items: subcategoryItems.map((item: any) => ({
                                id: item._id,
                                name: item.name,
                                value: item.value,
                                percentage: calculatePercentage(item.value, subcategoryTotal),
                                lastUpdated: item.lastUpdated,
                            })),
                        });
                    }
                }

                return {
                    id: parent._id,
                    name: parent.name,
                    total: categoryTotal,
                    percentage: calculatePercentage(categoryTotal, current.totalLiabilities),
                    subcategories: categoryItems,
                };
            })
        );

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Financial dashboard fetched successfully',
            data: {
                month: monthString,
                summary: {
                    netWorth: current.netWorth,
                    totalAssets: current.totalAssets,
                    totalLiabilities: current.totalLiabilities,
                    changes: {
                        netWorth: calculateChange(current.netWorth, previous.netWorth),
                        assets: calculateChange(current.totalAssets, previous.totalAssets),
                        liabilities: calculateChange(
                            current.totalLiabilities,
                            previous.totalLiabilities
                        ),
                    },
                },
                assets: {
                    total: current.totalAssets,
                    changeFromLastMonth: calculateChange(
                        current.totalAssets,
                        previous.totalAssets
                    ),
                    categories: assetCategories.filter((cat) => cat.total > 0),
                },
                liabilities: {
                    total: current.totalLiabilities,
                    changeFromLastMonth: calculateChange(
                        current.totalLiabilities,
                        previous.totalLiabilities
                    ),
                    categories: liabilityCategories.filter((cat) => cat.total > 0),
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
