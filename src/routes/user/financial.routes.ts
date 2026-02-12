import { Router } from 'express';
import {
    addAssets,
    fetchAssets,
    fetchAssetSubcategoryItems,
    updateAsset,
    deleteAsset,
    addLiabilities,
    fetchLiabilities,
    fetchLiabilitySubcategoryItems,
    updateLiability,
    deleteLiability,
    fetchNetWorthStatement,
    fetchNetWorthOverview,
    fetchBudgetingOverview,
    fetchBudgetCategoryItems,
    addBudgetItems,
    updateBudgetItem,
    deleteBudgetItem,
} from '../../controllers/user/financial.controller.js';

import schemaValidator from '../../validators/schemaValidator.js';
import { auth } from '../../middlewares/common/auth.middleware.js';
import {
    isValidCategoryId,
    isValidAssetCategoryId,
    isValidLiabilityCategoryId,
    isValidItemId,
    checkDuplicateAssetNames,
    checkDuplicateLiabilityNames,
    checkDuplicateBudgetNames,
    checkDuplicateAssetNameOnUpdate,
    checkDuplicateLiabilityNameOnUpdate,
    checkDuplicateBudgetNameOnUpdate,
} from '../../middlewares/user/financial.middleware.js';

const router = Router();

// ==================== ASSET ROUTES ====================
router.post(
    '/assets/add-items',
    auth,
    schemaValidator('/financial/assets/add-items'),
    isValidCategoryId,
    isValidAssetCategoryId,
    checkDuplicateAssetNames,
    addAssets
);

router.get('/assets/:categoryId', auth, fetchAssets);

router.get('/assets/:categoryId/:subCategoryId', auth, fetchAssetSubcategoryItems);

router.put(
    '/assets/:itemId',
    auth,
    schemaValidator('/financial/assets/:itemId'),
    isValidItemId,
    checkDuplicateAssetNameOnUpdate,
    updateAsset
);

router.delete('/assets/:itemId', auth, isValidItemId, deleteAsset);

// ==================== LIABILITY ROUTES ====================
router.post(
    '/liabilities/add-items',
    auth,
    schemaValidator('/financial/liabilities/add-items'),
    isValidCategoryId,
    isValidLiabilityCategoryId,
    checkDuplicateLiabilityNames,
    addLiabilities
);

router.get('/liabilities/:categoryId', auth, fetchLiabilities);

router.get('/liabilities/:categoryId/:subCategoryId', auth, fetchLiabilitySubcategoryItems);

router.put(
    '/liabilities/:itemId',
    auth,
    schemaValidator('/financial/liabilities/:itemId'),
    isValidItemId,
    checkDuplicateLiabilityNameOnUpdate,
    updateLiability
);

router.delete('/liabilities/:itemId', auth, isValidItemId, deleteLiability);

// ==================== NET WORTH ROUTES ====================
router.get('/net-worth-overview', auth, fetchNetWorthOverview);

router.get('/net-worth-statement', auth, fetchNetWorthStatement);

// ==================== BUDGETING ROUTES ====================
router.get('/budgeting', auth, fetchBudgetingOverview);

router.get('/budgeting/:categoryId', auth, fetchBudgetCategoryItems);

router.post(
    '/budgeting/add-items',
    auth,
    schemaValidator('/financial/budgeting/add-items'),
    checkDuplicateBudgetNames,
    addBudgetItems
);

router.put(
    '/budgeting/:itemId',
    auth,
    schemaValidator('/financial/budgeting/:itemId'),
    checkDuplicateBudgetNameOnUpdate,
    updateBudgetItem
);

router.delete('/budgeting/:itemId', auth, deleteBudgetItem);

export default router;
