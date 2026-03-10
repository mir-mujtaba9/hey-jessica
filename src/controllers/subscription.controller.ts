import { Request, Response } from 'express';
import { sendResponse } from '../util/utilities.js';
import Subscription from '../models/subscription.js';
import User from '../models/user.js';
import revenueCatService from '../services/revenuecat/revenuecat.service.js';
import { ObjectId } from 'mongoose';

/**
 * Handle RevenueCat webhook events
 * POST /api/subscriptions/webhook
 */
export const handleWebhook = async (req: Request, res: Response) => {
    try {
        const signature = req.headers['x-signature'] as string | undefined;
        const rawBody = JSON.stringify(req.body);

        // Verify webhook signature
        const isValid = revenueCatService.verifyWebhookSignature(signature, rawBody);
        if (!isValid) {
            console.error('RevenueCat: Invalid webhook signature');
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Invalid signature',
                data: {},
            });
        }

        // Parse the webhook event
        const webhookEvent = revenueCatService.parseWebhookEvent(req.body);
        const { event } = webhookEvent;

        console.log(`RevenueCat Webhook: ${event.type} for user ${event.app_user_id}`);

        // Check for duplicate events (idempotency)
        const existingEvent = await Subscription.findOne({ revenueCatEventId: event.id });
        if (existingEvent) {
            console.log(`RevenueCat: Duplicate event ${event.id}, skipping`);
            return sendResponse(res, {
                statusCode: 200,
                success: true,
                message: 'Event already processed',
                data: {},
            });
        }

        // Get user
        const user = await User.findById(event.app_user_id);
        if (!user) {
            console.error(`RevenueCat: User not found: ${event.app_user_id}`);
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        // Handle different event types
        switch (event.type) {
            case 'INITIAL_PURCHASE':
                await handleInitialPurchase(user._id, event);
                break;

            case 'RENEWAL':
                await handleRenewal(user._id, event);
                break;

            case 'CANCELLATION':
                await handleCancellation(user._id, event);
                break;

            case 'UNCANCELLATION':
                await handleUncancellation(user._id, event);
                break;

            case 'NON_RENEWING_PURCHASE':
                await handleNonRenewingPurchase(user._id, event);
                break;

            case 'EXPIRATION':
                await handleExpiration(user._id, event);
                break;

            case 'BILLING_ISSUE':
                await handleBillingIssue(user._id, event);
                break;

            case 'PRODUCT_CHANGE':
                await handleProductChange(user._id, event);
                break;

            default:
                console.log(`RevenueCat: Unhandled event type: ${event.type}`);
        }

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Webhook processed successfully',
            data: {},
        });
    } catch (error: any) {
        console.error('RevenueCat: Webhook error:', error);
        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Webhook processing failed',
            data: { error: error.message },
        });
    }
};

/**
 * Get user's subscription status
 * GET /api/subscriptions/status
 */
export const getSubscriptionStatus = async (req: Request, res: Response) => {
    try {
        const userId = req.user!._id;

        // Get active subscription from database
        const subscription = await Subscription.findOne({
            userId,
            isActive: true
        }).sort({ createdAt: -1 });

        if (!subscription) {
            // If no DB subscription, check RevenueCat directly (use stored revenueCatCustomerId if available)
            const user = await User.findById(userId);
            const rcAppUserId = (user && user.revenueCatCustomerId) ? user.revenueCatCustomerId : userId.toString();

            try {
                console.log(`Subscription: checking RevenueCat for appUserId=${rcAppUserId}`);
                const subscriberInfo = await revenueCatService.getSubscriberInfo(rcAppUserId);
                console.log('Subscription: RevenueCat subscriberInfo:', subscriberInfo ? { request_date: subscriberInfo.request_date } : null);
                const entitlements = subscriberInfo?.subscriber?.entitlements || {};
                const subscriptionsObj = subscriberInfo?.subscriber?.subscriptions || {};
                console.log('Subscription: revenuecat entitlements keys=', Object.keys(entitlements || {}));
                console.log('Subscription: revenuecat subscriptions keys=', Object.keys(subscriptionsObj || {}));

                // Find any active entitlement (not just 'premium')
                let activeEntitlement: any = null;
                for (const [eid, ent] of Object.entries(entitlements)) {
                    const expires = (ent as any).expires_date;
                    if (expires === null || new Date(expires) > new Date()) {
                        activeEntitlement = ent;
                        break;
                    }
                }

                // Fallback: find any active product in subscriptions
                let fallbackProductId: string | null = null;
                if (!activeEntitlement) {
                    for (const [pid, sub] of Object.entries(subscriptionsObj)) {
                        const expires = (sub as any).expires_date;
                        if (expires === null || new Date(expires) > new Date()) {
                            fallbackProductId = pid;
                            break;
                        }
                    }
                }

                if (activeEntitlement || fallbackProductId) {
                    if (activeEntitlement) {
                        const productId = activeEntitlement.product_identifier || activeEntitlement.product_id || fallbackProductId || 'unknown';

                        await updateOrCreateSubscription(userId, {
                            subscriptionStatus: 'active',
                            subscriptionTier: 'premium',
                            productId: productId,
                            expirationDate: activeEntitlement.expires_date ? new Date(activeEntitlement.expires_date) : null,
                            isLifetime: activeEntitlement.expires_date === null,
                            revenueCatCustomerId: subscriberInfo?.subscriber?.original_app_user_id || rcAppUserId
                        });
                    } else if (fallbackProductId) {
                        const subRecord: any = subscriptionsObj[fallbackProductId];
                        const expires = subRecord?.expires_date || null;

                        await updateOrCreateSubscription(userId, {
                            subscriptionStatus: 'active',
                            subscriptionTier: 'premium',
                            productId: fallbackProductId,
                            expirationDate: expires ? new Date(expires) : null,
                            isLifetime: expires === null,
                            revenueCatCustomerId: subscriberInfo?.subscriber?.original_app_user_id || rcAppUserId
                        });
                    }

                    return sendResponse(res, {
                        statusCode: 200,
                        success: true,
                        message: 'Subscription status retrieved from RevenueCat',
                        data: {
                            hasSubscription: true,
                            subscriptionTier: 'premium',
                            subscriptionStatus: 'active'
                        },
                    });
                }
            } catch (err) {
                console.error('Error checking RevenueCat for subscription status:', err);
            }

            return sendResponse(res, {
                statusCode: 200,
                success: true,
                message: 'No active subscription',
                data: {
                    hasSubscription: false,
                    subscriptionTier: 'free',
                    subscriptionStatus: 'free'
                },
            });
        }

        // Check if subscription is still valid
        const isValid = subscription.isLifetime || 
                       (subscription.subscriptionExpiresAt && new Date() < subscription.subscriptionExpiresAt);

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Subscription status retrieved',
            data: {
                hasSubscription: isValid,
                subscriptionTier: subscription.subscriptionTier,
                subscriptionStatus: subscription.subscriptionStatus,
                productId: subscription.productId,
                billingPeriod: subscription.billingPeriod,
                isLifetime: subscription.isLifetime,
                subscriptionStartedAt: subscription.subscriptionStartedAt,
                subscriptionExpiresAt: subscription.subscriptionExpiresAt,
                renewalDate: subscription.renewalDate,
                isTrialPeriod: subscription.isTrialPeriod,
                store: subscription.store
            },
        });

    } catch (error: any) {
        console.error('Error getting subscription status:', error);
        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Failed to get subscription status',
            data: {},
        });
    }
};

/**
 * Sync subscription with RevenueCat
 * POST /api/subscriptions/sync
 */
export const syncSubscription = async (req: Request, res: Response) => {
    try {
        const userId = req.user!._id;

        // Resolve RevenueCat app user id: prefer stored `revenueCatCustomerId`, fallback to backend user id
        const user = await User.findById(userId);
        const rcAppUserId = (user && user.revenueCatCustomerId) ? user.revenueCatCustomerId : userId.toString();
        console.log(`syncSubscription: using appUserId=${rcAppUserId}`);

        // Get subscriber info from RevenueCat
        const subscriberInfo = await revenueCatService.getSubscriberInfo(rcAppUserId);
        console.log('syncSubscription: RevenueCat subscriberInfo:', subscriberInfo ? { request_date: subscriberInfo.request_date } : null);

        if (!subscriberInfo) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Subscriber not found in RevenueCat',
                data: {},
            });
        }

        // Check for active entitlements (or fallback to subscriptions)
        const entitlements = subscriberInfo.subscriber.entitlements || {};
        const subscriptionsObj = subscriberInfo.subscriber.subscriptions || {};
        console.log('syncSubscription: revenuecat entitlements keys=', Object.keys(entitlements || {}));
        console.log('syncSubscription: revenuecat subscriptions keys=', Object.keys(subscriptionsObj || {}));

        const hasPremium = entitlements['premium'] &&
                          (entitlements['premium'].expires_date === null ||
                           new Date(entitlements['premium'].expires_date) > new Date());

        // Fallback: find any active product in subscriptions
        let fallbackProductId: string | null = null;
        if (!hasPremium) {
            for (const [pid, sub] of Object.entries(subscriptionsObj)) {
                const expires = (sub as any).expires_date;
                if (expires === null || new Date(expires) > new Date()) {
                    fallbackProductId = pid;
                    break;
                }
            }
        }

        if (hasPremium || fallbackProductId) {
            if (hasPremium) {
                const premiumEntitlement = entitlements['premium'];
                const productId = premiumEntitlement.product_identifier;

                // Update or create subscription
                await updateOrCreateSubscription(userId, {
                    subscriptionStatus: 'active',
                    subscriptionTier: 'premium',
                    productId: productId,
                    expirationDate: premiumEntitlement.expires_date ? new Date(premiumEntitlement.expires_date) : null,
                    isLifetime: premiumEntitlement.expires_date === null,
                    revenueCatCustomerId: subscriberInfo?.subscriber?.original_app_user_id || rcAppUserId
                });

                return sendResponse(res, {
                    statusCode: 200,
                    success: true,
                    message: 'Subscription synced successfully',
                    data: {
                        subscriptionTier: 'premium',
                        productId: productId
                    },
                });
            } else {
                const subRecord: any = subscriptionsObj[fallbackProductId as string];
                const expires = subRecord?.expires_date || null;

                await updateOrCreateSubscription(userId, {
                    subscriptionStatus: 'active',
                    subscriptionTier: 'premium',
                    productId: fallbackProductId as string,
                    expirationDate: expires ? new Date(expires) : null,
                    isLifetime: expires === null,
                    revenueCatCustomerId: subscriberInfo?.subscriber?.original_app_user_id || rcAppUserId
                });

                return sendResponse(res, {
                    statusCode: 200,
                    success: true,
                    message: 'Subscription synced successfully (from subscriptions object)',
                    data: {
                        subscriptionTier: 'premium',
                        productId: fallbackProductId
                    },
                });
            }
        } else {
            // No active subscription, set to free
            await User.findByIdAndUpdate(userId, {
                subscriptionStatus: 'free',
                subscriptionTier: 'free'
            });

            return sendResponse(res, {
                statusCode: 200,
                success: true,
                message: 'No active subscription found',
                data: {
                    subscriptionTier: 'free'
                },
            });
        }

    } catch (error: any) {
        console.error('Error syncing subscription:', error);
        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Failed to sync subscription',
            data: {},
        });
    }
};

/**
 * Get subscription history
 * GET /api/subscriptions/history
 */
export const getSubscriptionHistory = async (req: Request, res: Response) => {
    try {
        const userId = req.user!._id;

        const subscriptions = await Subscription.find({ userId })
            .sort({ createdAt: -1 })
            .select('-__v')
            .lean();

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Subscription history retrieved',
            data: { subscriptions },
        });

    } catch (error: any) {
        console.error('Error getting subscription history:', error);
        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Failed to get subscription history',
            data: {},
        });
    }
};

// ==================== Helper Functions ====================

/**
 * Handle INITIAL_PURCHASE event
 */
async function handleInitialPurchase(userId: ObjectId, event: any) {
    console.log(`Processing INITIAL_PURCHASE for user ${userId}`);

    const billingPeriod = revenueCatService.getBillingPeriodFromProductId(event.product_id);
    const isLifetime = revenueCatService.isLifetimeProduct(event.product_id);
    const expirationDate = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;

    // Deactivate any existing active subscriptions
    await Subscription.updateMany(
        { userId, isActive: true },
        { isActive: false }
    );

    // Create new subscription
    const subscription = await Subscription.create({
        userId,
        revenueCatCustomerId: event.app_user_id,
        subscriptionStatus: 'active',
        subscriptionTier: 'premium',
        productId: event.product_id,
        store: revenueCatService.mapStoreToSchema(event.store),
        entitlementId: event.entitlement_ids?.[0] || event.entitlement_id || 'premium',
        isActive: true,
        subscriptionStartedAt: new Date(event.purchased_at_ms),
        subscriptionExpiresAt: expirationDate,
        renewalDate: expirationDate,
        billingPeriod,
        priceInCents: event.price ? Math.round(event.price * 100) : undefined,
        currency: event.currency || 'USD',
        isTrialPeriod: event.is_trial_conversion === false,
        isLifetime,
        lastWebhookEvent: event.type,
        lastWebhookReceivedAt: new Date(),
        revenueCatEventId: event.id,
        originalPurchaseDate: new Date(event.purchased_at_ms),
        originalTransactionId: event.original_transaction_id,
        latestTransactionId: event.transaction_id
    });

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'active',
        subscriptionTier: 'premium',
        revenueCatCustomerId: event.app_user_id
    });

    console.log(`Subscription created for user ${userId}:`, subscription._id);
}

/**
 * Handle RENEWAL event
 */
async function handleRenewal(userId: ObjectId, event: any) {
    console.log(`Processing RENEWAL for user ${userId}`);

    const expirationDate = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;

    // Update existing subscription
    await Subscription.findOneAndUpdate(
        { userId, productId: event.product_id, isActive: true },
        {
            subscriptionExpiresAt: expirationDate,
            renewalDate: expirationDate,
            subscriptionStatus: 'active',
            lastWebhookEvent: event.type,
            lastWebhookReceivedAt: new Date(),
            latestTransactionId: event.transaction_id
        }
    );

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'active'
    });

    console.log(`Subscription renewed for user ${userId}`);
}

/**
 * Handle CANCELLATION event
 */
async function handleCancellation(userId: ObjectId, event: any) {
    console.log(`Processing CANCELLATION for user ${userId}`);

    // Update subscription status to cancelled
    // Keep subscription active until expiration date
    await Subscription.findOneAndUpdate(
        { userId, productId: event.product_id, isActive: true },
        {
            subscriptionStatus: 'cancelled',
            subscriptionCancelledAt: new Date(),
            lastWebhookEvent: event.type,
            lastWebhookReceivedAt: new Date()
        }
    );

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'cancelled'
    });

    console.log(`Subscription cancelled for user ${userId}`);
}

/**
 * Handle UNCANCELLATION event
 */
async function handleUncancellation(userId: ObjectId, event: any) {
    console.log(`Processing UNCANCELLATION for user ${userId}`);

    // Reactivate subscription
    await Subscription.findOneAndUpdate(
        { userId, productId: event.product_id },
        {
            subscriptionStatus: 'active',
            subscriptionCancelledAt: null,
            lastWebhookEvent: event.type,
            lastWebhookReceivedAt: new Date()
        }
    );

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'active'
    });

    console.log(`Subscription uncancelled for user ${userId}`);
}

/**
 * Handle NON_RENEWING_PURCHASE event (Lifetime purchase)
 */
async function handleNonRenewingPurchase(userId: ObjectId, event: any) {
    console.log(`Processing NON_RENEWING_PURCHASE (Lifetime) for user ${userId}`);

    // Deactivate any existing active subscriptions
    await Subscription.updateMany(
        { userId, isActive: true },
        { isActive: false }
    );

    // Create lifetime subscription
    await Subscription.create({
        userId,
        revenueCatCustomerId: event.app_user_id,
        subscriptionStatus: 'active',
        subscriptionTier: 'premium',
        productId: event.product_id,
        store: revenueCatService.mapStoreToSchema(event.store),
        entitlementId: event.entitlement_ids?.[0] || event.entitlement_id || 'premium',
        isActive: true,
        subscriptionStartedAt: new Date(event.purchased_at_ms),
        billingPeriod: 'lifetime',
        priceInCents: event.price ? Math.round(event.price * 100) : undefined,
        currency: event.currency || 'USD',
        isTrialPeriod: false,
        isLifetime: true,
        lastWebhookEvent: event.type,
        lastWebhookReceivedAt: new Date(),
        revenueCatEventId: event.id,
        originalPurchaseDate: new Date(event.purchased_at_ms),
        originalTransactionId: event.original_transaction_id,
        latestTransactionId: event.transaction_id
    });

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'active',
        subscriptionTier: 'premium',
        revenueCatCustomerId: event.app_user_id
    });

    console.log(`Lifetime subscription created for user ${userId}`);
}

/**
 * Handle EXPIRATION event
 */
async function handleExpiration(userId: ObjectId, event: any) {
    console.log(`Processing EXPIRATION for user ${userId}`);

    // Mark subscription as expired
    await Subscription.findOneAndUpdate(
        { userId, productId: event.product_id, isActive: true },
        {
            subscriptionStatus: 'expired',
            isActive: false,
            lastWebhookEvent: event.type,
            lastWebhookReceivedAt: new Date()
        }
    );

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'expired',
        subscriptionTier: 'free'
    });

    console.log(`Subscription expired for user ${userId}`);
}

/**
 * Handle BILLING_ISSUE event
 */
async function handleBillingIssue(userId: ObjectId, event: any) {
    console.log(`Processing BILLING_ISSUE for user ${userId}`);

    // Set subscription to grace period or billing retry
    await Subscription.findOneAndUpdate(
        { userId, productId: event.product_id, isActive: true },
        {
            subscriptionStatus: 'billing_retry',
            lastWebhookEvent: event.type,
            lastWebhookReceivedAt: new Date()
        }
    );

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: 'grace_period'
    });

    console.log(`Billing issue detected for user ${userId}`);
}

/**
 * Handle PRODUCT_CHANGE event (Upgrade/Downgrade)
 */
async function handleProductChange(userId: ObjectId, event: any) {
    console.log(`Processing PRODUCT_CHANGE for user ${userId}`);

    const billingPeriod = revenueCatService.getBillingPeriodFromProductId(event.product_id);
    const isLifetime = revenueCatService.isLifetimeProduct(event.product_id);
    const expirationDate = event.expiration_at_ms ? new Date(event.expiration_at_ms) : null;

    // Update existing subscription with new product
    await Subscription.findOneAndUpdate(
        { userId, isActive: true },
        {
            productId: event.product_id,
            billingPeriod,
            isLifetime,
            subscriptionExpiresAt: expirationDate,
            renewalDate: expirationDate,
            priceInCents: event.price ? Math.round(event.price * 100) : undefined,
            currency: event.currency || 'USD',
            lastWebhookEvent: event.type,
            lastWebhookReceivedAt: new Date(),
            latestTransactionId: event.transaction_id
        }
    );

    console.log(`Product changed for user ${userId} to ${event.product_id}`);
}

/**
 * Helper: Update or create subscription
 */
async function updateOrCreateSubscription(
    userId: ObjectId, 
    data: {
        subscriptionStatus: string;
        subscriptionTier: string;
        productId: string;
        expirationDate: Date | null;
        isLifetime: boolean;
        revenueCatCustomerId: string;
    }
) {
    // Deactivate existing subscriptions
    await Subscription.updateMany(
        { userId, isActive: true },
        { isActive: false }
    );

    const billingPeriod = revenueCatService.getBillingPeriodFromProductId(data.productId);

    // Create or update subscription
    const subscription = await Subscription.findOneAndUpdate(
        { userId, productId: data.productId },
        {
            revenueCatCustomerId: data.revenueCatCustomerId,
            subscriptionStatus: data.subscriptionStatus,
            subscriptionTier: data.subscriptionTier,
            productId: data.productId,
            isActive: true,
            subscriptionExpiresAt: data.expirationDate,
            renewalDate: data.expirationDate,
            billingPeriod,
            isLifetime: data.isLifetime,
            lastWebhookReceivedAt: new Date()
        },
        { upsert: true, new: true }
    );

    // Update user
    await User.findByIdAndUpdate(userId, {
        subscriptionStatus: data.subscriptionStatus,
        subscriptionTier: data.subscriptionTier,
        revenueCatCustomerId: data.revenueCatCustomerId
    });

    return subscription;
}
