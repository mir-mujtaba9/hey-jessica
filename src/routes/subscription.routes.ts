import express from 'express';
import { auth } from '../middlewares/common/auth.middleware.js';
import schemaValidator from '../validators/schemaValidator.js';
import {
    handleWebhook,
    getSubscriptionStatus,
    syncSubscription,
    getSubscriptionHistory
} from '../controllers/subscription.controller.js';

const router = express.Router();

/**
 * RevenueCat Webhook Endpoint
 * POST /api/subscriptions/webhook
 * This endpoint receives events from RevenueCat when subscription changes occur
 * No authentication required - validated via webhook signature
 */
router.post(
    '/webhook',
    express.json({ verify: (req: any, res, buf) => { req.rawBody = buf.toString(); } }),
    schemaValidator('/subscriptions/webhook'),
    handleWebhook
);

/**
 * Get User's Subscription Status
 * GET /api/subscriptions/status
 * Returns the current subscription status for the authenticated user
 */
router.get(
    '/status',
    auth,
    getSubscriptionStatus
);

/**
 * Sync Subscription with RevenueCat
 * POST /api/subscriptions/sync
 * Manually syncs the user's subscription with RevenueCat API
 * Useful for restore purchases or when subscription state might be out of sync
 */
router.post(
    '/sync',
    auth,
    syncSubscription
);

/**
 * Get Subscription History
 * GET /api/subscriptions/history
 * Returns all past and current subscriptions for the authenticated user
 */
router.get(
    '/history',
    auth,
    getSubscriptionHistory
);

export default router;
