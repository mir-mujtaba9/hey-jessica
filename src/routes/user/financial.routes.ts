import { Router } from 'express';
import {
    fetchCategories,
    addAssets,
    fetchAssets,
    updateAsset,
    deleteAsset,
    addLiabilities,
    fetchLiabilities,
    updateLiability,
    deleteLiability,
    fetchCurrentNetWorth,
    fetchNetWorthHistory,
    fetchFinancialDashboard,
} from '../../controllers/user/financial.controller.js';

import schemaValidator from '../../validators/schemaValidator.js';
import { auth } from '../../middlewares/common/auth.middleware.js';
import {
    isValidCategoryId,
    isValidAssetCategoryId,
    isValidLiabilityCategoryId,
    isValidItemId,
} from '../../middlewares/user/financial.middleware.js';

const router = Router();

// ==================== CATEGORY ROUTES ====================
router.get('/categories', auth, fetchCategories);

// ==================== ASSET ROUTES ====================
router.post(
    '/assets',
    auth,
    schemaValidator('/financial/assets'),
    isValidCategoryId,
    isValidAssetCategoryId,
    addAssets
);

router.get('/assets', auth, fetchAssets);

router.put(
    '/assets/:itemId',
    auth,
    schemaValidator('/financial/assets/:itemId'),
    isValidItemId,
    updateAsset
);

router.delete('/assets/:itemId', auth, isValidItemId, deleteAsset);

// ==================== LIABILITY ROUTES ====================
router.post(
    '/liabilities',
    auth,
    schemaValidator('/financial/liabilities'),
    isValidCategoryId,
    isValidLiabilityCategoryId,
    addLiabilities
);

router.get('/liabilities', auth, fetchLiabilities);

router.put(
    '/liabilities/:itemId',
    auth,
    schemaValidator('/financial/liabilities/:itemId'),
    isValidItemId,
    updateLiability
);

router.delete('/liabilities/:itemId', auth, isValidItemId, deleteLiability);

// ==================== NET WORTH ROUTES ====================
router.get('/net-worth/current', auth, fetchCurrentNetWorth);

router.get('/net-worth/history', auth, fetchNetWorthHistory);

// ==================== DASHBOARD ROUTE ====================
router.get('/dashboard', auth, fetchFinancialDashboard);

export default router;
