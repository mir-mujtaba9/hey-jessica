import { Schema, model, ObjectId } from 'mongoose';

export interface ISubscription {
    _id: ObjectId;
    userId: ObjectId;
    
    // RevenueCat Integration
    revenueCatCustomerId: string;
    
    // Subscription Details
    subscriptionStatus: 'free' | 'active' | 'cancelled' | 'expired' | 'grace_period' | 'billing_retry';
    subscriptionTier: 'free' | 'premium';
    
    // Product Info
    productId: string; // 'rc_monthly', 'rc_annual', 'rc_lifetime'
    store: 'app_store' | 'play_store' | 'promotional';
    
    // Entitlement
    entitlementId: string; // 'premium'
    isActive: boolean;
    
    // Dates
    subscriptionStartedAt?: Date;
    subscriptionExpiresAt?: Date;
    subscriptionCancelledAt?: Date;
    renewalDate?: Date;
    
    // Billing
    billingPeriod: 'monthly' | 'yearly' | 'lifetime';
    priceInCents?: number;
    currency?: string;
    
    // Trial
    isTrialPeriod: boolean;
    trialExpiresAt?: Date;
    
    // Lifetime
    isLifetime: boolean;
    
    // Webhook Data
    lastWebhookEvent?: string;
    lastWebhookReceivedAt?: Date;
    revenueCatEventId?: string; // For idempotency
    
    // Transaction Info
    originalPurchaseDate?: Date;
    originalTransactionId?: string;
    latestTransactionId?: string;
}

const subscriptionSchema = new Schema<ISubscription>(
    {
        userId: { 
            type: Schema.Types.ObjectId, 
            ref: 'users', 
            required: true,
            index: true 
        },
        
        // RevenueCat Integration
        revenueCatCustomerId: { 
            type: String, 
            required: true,
            index: true 
        },
        
        // Subscription Details
        subscriptionStatus: {
            type: String,
            enum: ['free', 'active', 'cancelled', 'expired', 'grace_period', 'billing_retry'],
            default: 'free',
            index: true
        },
        subscriptionTier: {
            type: String,
            enum: ['free', 'premium'],
            default: 'free',
            index: true
        },
        
        // Product Info
        productId: { 
            type: String, 
            default: 'free' 
        }, // 'rc_monthly', 'rc_annual', 'rc_lifetime', 'free'
        store: {
            type: String,
            enum: ['app_store', 'play_store', 'promotional'],
            required: false
        },
        
        // Entitlement
        entitlementId: { 
            type: String, 
            default: 'free' 
        }, // 'premium', 'free'
        isActive: { 
            type: Boolean, 
            default: false,
            index: true 
        },
        
        // Dates
        subscriptionStartedAt: { type: Date },
        subscriptionExpiresAt: { type: Date, index: true },
        subscriptionCancelledAt: { type: Date },
        renewalDate: { type: Date },
        
        // Billing
        billingPeriod: {
            type: String,
            enum: ['monthly', 'yearly', 'lifetime'],
            required: false
        },
        priceInCents: { type: Number },
        currency: { type: String, default: 'USD' },
        
        // Trial
        isTrialPeriod: { type: Boolean, default: false },
        trialExpiresAt: { type: Date },
        
        // Lifetime
        isLifetime: { type: Boolean, default: false },
        
        // Webhook Data
        lastWebhookEvent: { type: String },
        lastWebhookReceivedAt: { type: Date },
        revenueCatEventId: { type: String, sparse: true, unique: true }, // For idempotency
        
        // Transaction Info
        originalPurchaseDate: { type: Date },
        originalTransactionId: { type: String },
        latestTransactionId: { type: String }
    },
    { timestamps: true }
);

// Compound indexes
subscriptionSchema.index({ userId: 1, subscriptionStatus: 1 });
subscriptionSchema.index({ revenueCatCustomerId: 1, isActive: 1 });

// Method to check if subscription is valid
subscriptionSchema.methods.isValid = function(): boolean {
    if (this.isLifetime && this.subscriptionStatus === 'active') {
        return true;
    }
    
    if (this.subscriptionStatus === 'active' && this.subscriptionExpiresAt) {
        return new Date() < this.subscriptionExpiresAt;
    }
    
    return false;
};

// Static method to get active subscription for user
subscriptionSchema.statics.getActiveSubscription = async function(userId: ObjectId) {
    return await this.findOne({
        userId,
        isActive: true,
        $or: [
            { isLifetime: true },
            { subscriptionExpiresAt: { $gt: new Date() } }
        ]
    });
};

const Subscription = model<ISubscription>('subscriptions', subscriptionSchema);

export default Subscription;
