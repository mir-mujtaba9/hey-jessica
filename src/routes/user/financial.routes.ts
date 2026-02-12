import { Router } from 'express';
import {
    addAssets,
    fetchAssets,
    updateAsset,
    deleteAsset,
    addLiabilities,
    fetchLiabilities,
    updateLiability,
    deleteLiability,
    fetchNetWorthStatement,
    fetchNetWorthOverview,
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

// ==================== ASSET ROUTES ====================
router.post(
    '/assets',
    auth,
    schemaValidator('/financial/assets'),
    isValidCategoryId,
    isValidAssetCategoryId,
    addAssets
);

router.get('/assets/:categoryName', auth, fetchAssets);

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

router.get('/liabilities/:categoryName', auth, fetchLiabilities);

router.put(
    '/liabilities/:itemId',
    auth,
    schemaValidator('/financial/liabilities/:itemId'),
    isValidItemId,
    updateLiability
);

router.delete('/liabilities/:itemId', auth, isValidItemId, deleteLiability);

// ==================== NET WORTH ROUTES ====================
router.get('/net-worth-overview', auth, fetchNetWorthOverview);

router.get('/net-worth-statement', auth, fetchNetWorthStatement);

export default router;
