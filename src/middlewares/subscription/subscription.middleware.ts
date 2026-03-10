import { Request, Response, NextFunction } from 'express';
import { sendResponse } from '../../util/utilities.js';
import Subscription from '../../models/subscription.js';
import User from '../../models/user.js';

/**
 * Middleware to check if user has an active subscription
 * Usage: router.get('/premium-route', authenticate, requireActiveSubscription, controller)
 */
export const requireActiveSubscription = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        if (!req.user) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Unauthorized',
                data: {},
            });
        }

        const userId = req.user._id;

        // Check user's subscription status first (fast check)
        const user = await User.findById(userId).select('subscriptionStatus subscriptionTier');
        
        if (!user) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'User not found',
                data: {},
            });
        }

        // Allow if user has active subscription status
        if (user.subscriptionStatus === 'active' && user.subscriptionTier !== 'free') {
            return next();
        }

        // Double-check with subscription collection
        const subscription = await Subscription.findOne({
            userId,
            isActive: true,
            subscriptionStatus: 'active'
        });

        if (!subscription) {
            return sendResponse(res, {
                statusCode: 403,
                success: false,
                message: 'Premium subscription required',
                data: {
                    requiresSubscription: true,
                    subscriptionTier: 'free'
                },
            });
        }

        // Check if subscription is expired
        if (!subscription.isLifetime && subscription.subscriptionExpiresAt) {
            if (new Date() > subscription.subscriptionExpiresAt) {
                return sendResponse(res, {
                    statusCode: 403,
                    success: false,
                    message: 'Subscription expired',
                    data: {
                        requiresSubscription: true,
                        subscriptionTier: 'free'
                    },
                });
            }
        }

        // Attach subscription to request for use in controller
        req.subscription = subscription;
        next();

    } catch (error: any) {
        console.error('Error in requireActiveSubscription middleware:', error);
        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Internal server error',
            data: {},
        });
    }
};

/**
 * Middleware to check if user has a specific subscription tier
 * Usage: router.get('/premium-route', authenticate, requireSubscriptionTier(['premium']), controller)
 */
export const requireSubscriptionTier = (allowedTiers: string[]) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            if (!req.user) {
                return sendResponse(res, {
                    statusCode: 401,
                    success: false,
                    message: 'Unauthorized',
                    data: {},
                });
            }

            const userId = req.user._id;

            // Check user's subscription tier
            const user = await User.findById(userId).select('subscriptionStatus subscriptionTier');
            
            if (!user) {
                return sendResponse(res, {
                    statusCode: 404,
                    success: false,
                    message: 'User not found',
                    data: {},
                });
            }

            // Check if user's tier is in allowed tiers
            if (allowedTiers.includes(user.subscriptionTier)) {
                // Verify subscription is active
                if (user.subscriptionStatus === 'active' || user.subscriptionTier === 'free') {
                    return next();
                }
            }

            return sendResponse(res, {
                statusCode: 403,
                success: false,
                message: `Subscription tier '${allowedTiers.join("' or '")}' required`,
                data: {
                    requiresSubscription: true,
                    currentTier: user.subscriptionTier,
                    requiredTiers: allowedTiers
                },
            });

        } catch (error: any) {
            console.error('Error in requireSubscriptionTier middleware:', error);
            return sendResponse(res, {
                statusCode: 500,
                success: false,
                message: 'Internal server error',
                data: {},
            });
        }
    };
};

/**
 * Middleware to check if user has a specific entitlement
 * Usage: router.get('/premium-route', authenticate, requireEntitlement('premium'), controller)
 */
export const requireEntitlement = (entitlementId: string) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            if (!req.user) {
                return sendResponse(res, {
                    statusCode: 401,
                    success: false,
                    message: 'Unauthorized',
                    data: {},
                });
            }

            const userId = req.user._id;

            // Check for active subscription with the required entitlement
            const subscription = await Subscription.findOne({
                userId,
                isActive: true,
                subscriptionStatus: 'active',
                entitlementId: entitlementId
            });

            if (!subscription) {
                return sendResponse(res, {
                    statusCode: 403,
                    success: false,
                    message: `Entitlement '${entitlementId}' required`,
                    data: {
                        requiresSubscription: true,
                        requiredEntitlement: entitlementId
                    },
                });
            }

            // Check if subscription is expired
            if (!subscription.isLifetime && subscription.subscriptionExpiresAt) {
                if (new Date() > subscription.subscriptionExpiresAt) {
                    return sendResponse(res, {
                        statusCode: 403,
                        success: false,
                        message: 'Subscription expired',
                        data: {
                            requiresSubscription: true,
                            requiredEntitlement: entitlementId
                        },
                    });
                }
            }

            // Attach subscription to request
            req.subscription = subscription;
            next();

        } catch (error: any) {
            console.error('Error in requireEntitlement middleware:', error);
            return sendResponse(res, {
                statusCode: 500,
                success: false,
                message: 'Internal server error',
                data: {},
            });
        }
    };
};

/**
 * Middleware to check subscription status (doesn't block request)
 * Adds subscription info to request object
 * Usage: router.get('/route', authenticate, checkSubscription, controller)
 */
export const checkSubscription = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        if (!req.user) {
            return next();
        }

        const userId = req.user._id;

        // Get active subscription
        const subscription = await Subscription.findOne({
            userId,
            isActive: true
        });

        if (subscription) {
            // Check if still valid
            const isValid = subscription.isLifetime || 
                          (subscription.subscriptionExpiresAt && new Date() < subscription.subscriptionExpiresAt);
            
            if (isValid) {
                req.subscription = subscription;
                req.hasPremium = subscription.subscriptionTier === 'premium';
            }
        } else {
            req.hasPremium = false;
        }

        next();

    } catch (error: any) {
        console.error('Error in checkSubscription middleware:', error);
        // Don't block the request, just continue
        next();
    }
};

/**
 * Middleware to allow free tier access or premium
 * Usage: router.get('/route', authenticate, allowFreeOrPremium, controller)
 */
export const allowFreeOrPremium = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        if (!req.user) {
            return sendResponse(res, {
                statusCode: 401,
                success: false,
                message: 'Unauthorized',
                data: {},
            });
        }

        // This middleware allows both free and premium users
        // Just attach subscription info if available
        const userId = req.user._id;

        const subscription = await Subscription.findOne({
            userId,
            isActive: true,
            subscriptionStatus: 'active'
        });

        if (subscription) {
            req.subscription = subscription;
            req.hasPremium = subscription.subscriptionTier === 'premium';
        } else {
            req.hasPremium = false;
        }

        next();

    } catch (error: any) {
        console.error('Error in allowFreeOrPremium middleware:', error);
        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Internal server error',
            data: {},
        });
    }
};
