import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';

interface RevenueCatSubscriberResponse {
    request_date: string;
    request_date_ms: number;
    subscriber: {
        entitlements: Record<string, any>;
        subscriptions: Record<string, any>;
        non_subscriptions: Record<string, any>;
        original_app_user_id: string;
        original_application_version: string | null;
        original_purchase_date: string | null;
        management_url: string | null;
        first_seen: string;
        last_seen: string;
    };
}

interface RevenueCatWebhookEvent {
    api_version: string;
    event: {
        id: string;
        type: string;
        app_user_id: string;
        aliases: string[];
        original_app_user_id: string;
        product_id: string;
        period_type: string;
        purchased_at_ms: number;
        expiration_at_ms?: number;
        store: string;
        environment: string;
        entitlement_ids?: string[];
        entitlement_id?: string;
        presented_offering_id?: string;
        transaction_id?: string;
        original_transaction_id?: string;
        is_trial_conversion?: boolean;
        price?: number;
        currency?: string;
        price_in_purchased_currency?: number;
        subscriber_attributes?: Record<string, any>;
        takehome_percentage?: number;
        offer_code?: string;
        tax_percentage?: number;
        commission_percentage?: number;
    };
}

class RevenueCatService {
    private apiClient: AxiosInstance;
    private secretKey: string;
    private webhookAuthKey: string | null;

    constructor() {
        this.secretKey = process.env.REVENUECAT_SECRET_KEY || '';
        this.webhookAuthKey = process.env.REVENUECAT_WEBHOOK_AUTH_KEY || null;

        this.apiClient = axios.create({
            baseURL: 'https://api.revenuecat.com/v1',
            headers: {
                'Authorization': `Bearer ${this.secretKey}`,
                'Content-Type': 'application/json',
                'X-Platform': 'server'
            },
            timeout: 10000
        });
    }

    /**
     * Verify webhook signature from RevenueCat
     * @param signature - The X-Signature header from webhook request
     * @param rawBody - The raw request body as string
     * @returns boolean indicating if signature is valid
     */
    verifyWebhookSignature(signature: string | undefined, rawBody: string): boolean {
        if (!this.webhookAuthKey) {
            console.warn('RevenueCat: Webhook auth key not configured. Skipping signature verification.');
            return true; // Allow in development mode
        }

        if (!signature) {
            console.error('RevenueCat: No signature provided in webhook request');
            return false;
        }

        try {
            const hmac = crypto.createHmac('sha256', this.webhookAuthKey);
            hmac.update(rawBody);
            const expectedSignature = hmac.digest('hex');
            
            return crypto.timingSafeEqual(
                Buffer.from(signature),
                Buffer.from(expectedSignature)
            );
        } catch (error) {
            console.error('RevenueCat: Error verifying webhook signature:', error);
            return false;
        }
    }

    /**
     * Get subscriber information from RevenueCat
     * @param appUserId - The app user ID (your backend user ID)
     * @returns Subscriber information
     */
    async getSubscriberInfo(appUserId: string): Promise<RevenueCatSubscriberResponse | null> {
        try {
            console.log(`RevenueCat: fetching subscriber for appUserId=${appUserId}`);
            const response = await this.apiClient.get<RevenueCatSubscriberResponse>(`/subscribers/${appUserId}`);
            console.log(`RevenueCat: fetched subscriber for ${appUserId} - status=${response.status}`);
            if (response.data && response.data.subscriber) {
                console.log('RevenueCat: subscriber entitlements keys=', Object.keys(response.data.subscriber.entitlements || {}));
            }
            return response.data;
        } catch (error: any) {
            if (error.response?.status === 404) {
                console.log(`RevenueCat: Subscriber not found: ${appUserId}`);
                return null;
            }
            console.error('RevenueCat: Error fetching subscriber info:', error.response?.data || error.message);
            throw error;
        }
    }

    /**
     * Check if user has active entitlement
     * @param appUserId - The app user ID
     * @param entitlementId - The entitlement to check (e.g., 'premium')
     * @returns boolean indicating if user has active entitlement
     */
    async hasActiveEntitlement(appUserId: string, entitlementId: string): Promise<boolean> {
        try {
            const subscriberInfo = await this.getSubscriberInfo(appUserId);
            
            if (!subscriberInfo) {
                return false;
            }

            const entitlement = subscriberInfo.subscriber.entitlements[entitlementId];
            
            if (!entitlement) {
                return false;
            }

            // Check if entitlement is active
            const expirationDate = entitlement.expires_date;
            if (expirationDate === null) {
                // Lifetime entitlement
                return true;
            }

            // Check if not expired
            return new Date(expirationDate) > new Date();
        } catch (error) {
            console.error('RevenueCat: Error checking entitlement:', error);
            return false;
        }
    }

    /**
     * Get active subscriptions for a user
     * @param appUserId - The app user ID
     * @returns Active subscription details
     */
    async getActiveSubscriptions(appUserId: string): Promise<any[]> {
        try {
            const subscriberInfo = await this.getSubscriberInfo(appUserId);
            
            if (!subscriberInfo) {
                return [];
            }

            const activeSubscriptions = [];
            const subscriptions = subscriberInfo.subscriber.subscriptions;

            for (const [productId, subscription] of Object.entries(subscriptions)) {
                const expirationDate = (subscription as any).expires_date;
                
                // Check if subscription is active
                if (expirationDate === null || new Date(expirationDate) > new Date()) {
                    activeSubscriptions.push({
                        productId,
                        ...subscription
                    });
                }
            }

            return activeSubscriptions;
        } catch (error) {
            console.error('RevenueCat: Error getting active subscriptions:', error);
            return [];
        }
    }

    /**
     * Parse webhook event
     * @param payload - The webhook payload
     * @returns Parsed event data
     */
    parseWebhookEvent(payload: any): RevenueCatWebhookEvent {
        return payload as RevenueCatWebhookEvent;
    }

    /**
     * Get product billing period from product ID
     * @param productId - The product ID (e.g., 'rc_monthly', 'rc_annual', 'rc_lifetime')
     * @returns Billing period
     */
    getBillingPeriodFromProductId(productId: string): 'monthly' | 'yearly' | 'lifetime' {
        const lowerProductId = productId.toLowerCase();
        
        if (lowerProductId.includes('monthly') || lowerProductId.includes('rc_monthly')) {
            return 'monthly';
        }
        if (lowerProductId.includes('annual') || lowerProductId.includes('yearly') || lowerProductId.includes('rc_annual')) {
            return 'yearly';
        }
        if (lowerProductId.includes('lifetime') || lowerProductId.includes('rc_lifetime')) {
            return 'lifetime';
        }
        
        return 'monthly'; // Default
    }

    /**
     * Map store name from RevenueCat to our schema
     * @param store - The store from RevenueCat ('app_store', 'play_store', etc.)
     * @returns Mapped store name
     */
    mapStoreToSchema(store: string): 'app_store' | 'play_store' | 'promotional' {
        const lowerStore = store.toLowerCase();
        
        if (lowerStore.includes('app_store') || lowerStore.includes('ios')) {
            return 'app_store';
        }
        if (lowerStore.includes('play_store') || lowerStore.includes('android')) {
            return 'play_store';
        }
        
        return 'promotional';
    }

    /**
     * Check if product is lifetime
     * @param productId - The product ID
     * @returns boolean indicating if product is lifetime
     */
    isLifetimeProduct(productId: string): boolean {
        return productId.toLowerCase().includes('lifetime') || 
               productId.toLowerCase().includes('rc_lifetime');
    }

    /**
     * Revoke promotional entitlement (backend only)
     * @param appUserId - The app user ID
     * @param entitlementId - The entitlement to revoke
     */
    async revokePromotionalEntitlement(appUserId: string, entitlementId: string): Promise<boolean> {
        try {
            await this.apiClient.post(
                `/subscribers/${appUserId}/entitlements/${entitlementId}/revoke`
            );
            return true;
        } catch (error: any) {
            console.error('RevenueCat: Error revoking entitlement:', error.response?.data || error.message);
            return false;
        }
    }

    /**
     * Grant promotional entitlement (backend only)
     * @param appUserId - The app user ID
     * @param entitlementId - The entitlement to grant
     * @param duration - Duration in ISO 8601 format (e.g., 'P1M' for 1 month) or null for lifetime
     */
    async grantPromotionalEntitlement(
        appUserId: string, 
        entitlementId: string, 
        duration: string | null = null
    ): Promise<boolean> {
        try {
            const payload: any = {
                entitlement_id: entitlementId
            };

            if (duration) {
                payload.duration = duration;
            }

            await this.apiClient.post(
                `/subscribers/${appUserId}/entitlements`,
                payload
            );
            return true;
        } catch (error: any) {
            console.error('RevenueCat: Error granting entitlement:', error.response?.data || error.message);
            return false;
        }
    }
}

// Export singleton instance
export default new RevenueCatService();
