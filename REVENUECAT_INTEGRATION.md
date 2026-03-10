# RevenueCat Integration Guide
# Her Financial Journey - Backend

## Overview

This document provides complete instructions for integrating RevenueCat in-app purchases and subscriptions in the Her Financial Journey app.

---

## Table of Contents

1. [Initial Setup](#initial-setup)
2. [Backend Implementation](#backend-implementation)
3. [API Endpoints](#api-endpoints)
4. [Protecting Premium Routes](#protecting-premium-routes)
5. [Mobile Integration](#mobile-integration)
6. [Webhook Configuration](#webhook-configuration)
7. [Testing](#testing)
8. [Production Checklist](#production-checklist)

---

## 1. Initial Setup

### 1.1 RevenueCat Dashboard Setup

1. **Create Account**: Go to [revenuecat.com](https://www.revenuecat.com) and create an account
2. **Create a Project**: Name it "Her Financial Journey"
3. **Add Apps**:
   - Add your iOS app (Bundle ID)
   - Add your Android app (Package Name)

### 1.2 Configure Products

#### App Store Connect (iOS)
1. Create subscription products:
   - `rc_monthly` - Monthly Premium ($9.99/month)
   - `rc_annual` - Yearly Premium ($79.99/year)
   - `rc_lifetime` - Lifetime Premium ($99.99 one-time)

#### Google Play Console (Android)
1. Create the same subscription products:
   - `rc_monthly` - Monthly Premium ($9.99/month)
   - `rc_annual` - Yearly Premium ($79.99/year)
   - `rc_lifetime` - Lifetime Premium ($99.99 one-time)

### 1.3 RevenueCat Entitlements & Offerings

1. **Create Entitlement**: 
   - Name: `premium`
   - Attach all three products to this entitlement

2. **Create Offering**:
   - Identifier: `default`
   - Add packages:
     - `$rc_monthly` → Monthly package
     - `$rc_annual` → Annual package
     - `$rc_lifetime` → Lifetime package

### 1.4 Get API Keys

1. Go to **Settings → API Keys**
2. Copy your **Secret Key** (starts with `sk_`)
3. Copy your **Public Key** (starts with `appl_` for iOS, `goog_` for Android, or `test_` for sandbox)

---

## 2. Backend Implementation

### 2.1 Environment Variables

Copy `.env.example` to `.env` and update with your keys:

```env
REVENUECAT_SECRET_KEY=sk_UowsGOzAmeySDKztXGfDlCIZrAhTV
REVENUECAT_WEBHOOK_AUTH_KEY=  # Set this up later
REVENUECAT_PUBLIC_KEY_IOS=test_UFlsFKuoHlxzyeizkKtgUzBNIFw
REVENUECAT_PUBLIC_KEY_ANDROID=test_UFlsFKuoHlxzyeizkKtgUzBNIFw
```

### 2.2 Install Dependencies

The required packages are already in `package.json`. Just run:

```bash
npm install
```

### 2.3 Database Migration

The subscription fields are already added to the User model. When users first sign up, they will automatically have:
- `subscriptionStatus: 'free'`
- `subscriptionTier: 'free'`

No migration needed for existing users - default values will apply.

---

## 3. API Endpoints

### Base URL: `/api/v1/subscriptions`

#### 3.1 Get Subscription Status
```http
GET /api/v1/subscriptions/status
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "success": true,
  "message": "Subscription status retrieved",
  "data": {
    "hasSubscription": true,
    "subscriptionTier": "premium",
    "subscriptionStatus": "active",
    "productId": "rc_monthly",
    "billingPeriod": "monthly",
    "isLifetime": false,
    "subscriptionStartedAt": "2026-03-01T00:00:00.000Z",
    "subscriptionExpiresAt": "2026-04-01T00:00:00.000Z",
    "renewalDate": "2026-04-01T00:00:00.000Z",
    "isTrialPeriod": false,
    "store": "app_store"
  }
}
```

#### 3.2 Sync Subscription (Restore Purchases)
```http
POST /api/v1/subscriptions/sync
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "success": true,
  "message": "Subscription synced successfully",
  "data": {
    "subscriptionTier": "premium",
    "productId": "rc_monthly"
  }
}
```

#### 3.3 Get Subscription History
```http
GET /api/v1/subscriptions/history
Authorization: Bearer <jwt_token>
```

**Response:**
```json
{
  "success": true,
  "message": "Subscription history retrieved",
  "data": {
    "subscriptions": [...]
  }
}
```

#### 3.4 Webhook Endpoint (Internal - for RevenueCat)
```http
POST /api/v1/subscriptions/webhook
X-Signature: <signature from RevenueCat>
```

This endpoint is called by RevenueCat when subscription events occur.

---

## 4. Protecting Premium Routes

### 4.1 Available Middleware

#### `requireActiveSubscription`
Requires any active premium subscription:

```typescript
import { requireActiveSubscription } from './middlewares/subscription/subscription.middleware.js';

router.get('/premium-feature', 
  authenticate, 
  requireActiveSubscription, 
  controller
);
```

#### `requireSubscriptionTier(['premium'])`
Requires specific subscription tier:

```typescript
import { requireSubscriptionTier } from './middlewares/subscription/subscription.middleware.js';

router.get('/premium-feature', 
  authenticate, 
  requireSubscriptionTier(['premium']), 
  controller
);
```

#### `requireEntitlement('premium')`
Requires specific entitlement:

```typescript
import { requireEntitlement } from './middlewares/subscription/subscription.middleware.js';

router.get('/premium-feature', 
  authenticate, 
  requireEntitlement('premium'), 
  controller
);
```

#### `checkSubscription`
Adds subscription info without blocking (for features available to all):

```typescript
import { checkSubscription } from './middlewares/subscription/subscription.middleware.js';

router.get('/feature', 
  authenticate, 
  checkSubscription, 
  controller
);

// In controller:
if (req.hasPremium) {
  // Give premium experience
} else {
  // Give free experience
}
```

### 4.2 Example: Protecting a Route

```typescript
// routes/user/financial.routes.ts
import { requireActiveSubscription } from '../../middlewares/subscription/subscription.middleware.js';

// FREE feature - accessible to all
router.get('/budgeting/summary', 
  authenticate, 
  getBudgetSummary
);

// PREMIUM feature - requires active subscription
router.post('/budgeting/ai-recommendations', 
  authenticate, 
  requireActiveSubscription,
  getAIRecommendations
);
```

### 4.3 Example: Controller with Subscription Logic

```typescript
// controller
export const getFinancialData = async (req: Request, res: Response) => {
  const userId = req.user!._id;
  const isPremium = req.hasPremium;

  const data = await FinancialData.findOne({ userId });

  // Return different data based on subscription
  if (isPremium) {
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Financial data retrieved',
      data: {
        ...data,
        advancedAnalytics: calculateAdvancedAnalytics(data),
        aiInsights: generateAIInsights(data)
      }
    });
  } else {
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'Financial data retrieved',
      data: {
        ...data,
        premium: false,
        upgradeMessage: 'Upgrade to Premium for AI insights'
      }
    });
  }
};
```

---

## 5. Mobile Integration

### 5.1 React Native Setup

#### Install SDK
```bash
npm install react-native-purchases
cd ios && pod install
```

#### Configure SDK (App.tsx)
```typescript
import Purchases from 'react-native-purchases';

// Initialize on app start
useEffect(() => {
  const initRevenueCat = async () => {
    // Get user ID from your auth context
    const userId = user?._id;

    if (Platform.OS === 'ios') {
      await Purchases.configure({
        apiKey: 'test_UFlsFKuoHlxzyeizkKtgUzBNIFw',
        appUserID: userId
      });
    } else if (Platform.OS === 'android') {
      await Purchases.configure({
        apiKey: 'test_UFlsFKuoHlxzyeizkKtgUzBNIFw',
        appUserID: userId
      });
    }

    // Listen for customer info updates
    Purchases.addCustomerInfoUpdateListener((info) => {
      // Update your app state when subscription changes
      updateSubscriptionStatus(info);
    });
  };

  if (user) {
    initRevenueCat();
  }
}, [user]);
```

### 5.2 Subscription Screen

```typescript
// screens/SubscriptionScreen.tsx
import Purchases from 'react-native-purchases';

const SubscriptionScreen = () => {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchOfferings();
  }, []);

  const fetchOfferings = async () => {
    try {
      const offerings = await Purchases.getOfferings();
      if (offerings.current !== null) {
        setPackages(offerings.current.availablePackages);
      }
    } catch (error) {
      console.error('Error fetching offerings:', error);
    }
  };

  const purchasePackage = async (pkg) => {
    try {
      setLoading(true);
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      
      // Check if user now has premium entitlement
      if (customerInfo.entitlements.active['premium']) {
        // User is premium!
        Alert.alert('Success', 'Welcome to Premium!');
        navigation.navigate('Home');
      }
    } catch (error: any) {
      if (!error.userCancelled) {
        Alert.alert('Error', error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View>
      {packages.map((pkg) => (
        <TouchableOpacity 
          key={pkg.identifier}
          onPress={() => purchasePackage(pkg)}
        >
          <Text>{pkg.product.title}</Text>
          <Text>{pkg.product.priceString}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};
```

### 5.3 Check Entitlement Before Showing Premium Features

```typescript
// utils/subscription.ts
import Purchases from 'react-native-purchases';

export const checkPremiumStatus = async () => {
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    return customerInfo.entitlements.active['premium'] !== undefined;
  } catch (error) {
    console.error('Error checking premium status:', error);
    return false;
  }
};

// Use in components
const FeatureScreen = () => {
  const [isPremium, setIsPremium] = useState(false);

  useEffect(() => {
    checkPremiumStatus().then(setIsPremium);
  }, []);

  if (!isPremium) {
    return <UpgradePrompt />;
  }

  return <PremiumFeature />;
};
```

### 5.4 Restore Purchases

```typescript
const restorePurchases = async () => {
  try {
    const customerInfo = await Purchases.restorePurchases();
    
    if (customerInfo.entitlements.active['premium']) {
      Alert.alert('Success', 'Purchases restored!');
    } else {
      Alert.alert('No Purchases', 'No active subscriptions found');
    }
  } catch (error) {
    Alert.alert('Error', 'Failed to restore purchases');
  }
};
```

---

## 6. Webhook Configuration

### 6.1 Set Up Webhook in RevenueCat Dashboard

1. Go to **RevenueCat Dashboard → Integrations → Webhooks**
2. Click **Add Webhook**
3. **Webhook URL**: `https://your-api.com/api/v1/subscriptions/webhook`
4. **Authorization Header** (optional): Generate a secret key
   - Save this to your `.env` as `REVENUECAT_WEBHOOK_AUTH_KEY`
5. **Select Events**: Choose all events or specific ones:
   - INITIAL_PURCHASE
   - RENEWAL
   - CANCELLATION
   - EXPIRATION
   - BILLING_ISSUE
   - NON_RENEWING_PURCHASE
   - PRODUCT_CHANGE

### 6.2 Webhook Events Flow

```
User purchases → RevenueCat → Webhook fires → Your backend
                                                  ↓
                                          Update database
                                                  ↓
                                          User gets premium access
```

### 6.3 Testing Webhooks Locally

Use a tool like **ngrok** to expose your local server:

```bash
ngrok http 3000
```

Use the ngrok URL in RevenueCat webhook configuration:
```
https://abc123.ngrok.io/api/v1/subscriptions/webhook
```

---

## 7. Testing

### 7.1 Sandbox Testing (iOS)

1. Create a **Sandbox Tester** in App Store Connect
2. Sign out of your Apple ID on test device
3. Run the app and make a purchase
4. Sign in with sandbox tester account when prompted
5. Complete "purchase" (it's free in sandbox)

### 7.2 Sandbox Testing (Android)

1. Add test users in Google Play Console
2. Create a **closed testing track**
3. Install app from closed track
4. Make test purchases (free in testing)

### 7.3 Backend Testing

Test the webhook endpoint manually:

```bash
curl -X POST http://localhost:3000/api/v1/subscriptions/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "api_version": "1.0",
    "event": {
      "id": "test-event-123",
      "type": "INITIAL_PURCHASE",
      "app_user_id": "USER_ID_FROM_YOUR_DB",
      "product_id": "rc_monthly",
      "period_type": "normal",
      "purchased_at_ms": 1709510400000,
      "expiration_at_ms": 1712188800000,
      "store": "app_store",
      "environment": "SANDBOX",
      "entitlement_ids": ["premium"],
      "transaction_id": "test-transaction-123",
      "original_transaction_id": "test-transaction-123",
      "price": 9.99,
      "currency": "USD"
    }
  }'
```

### 7.4 Test Subscription Status

```bash
# Login and get JWT token
curl -X POST http://localhost:3000/api/v1/user/login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password"}'

# Get subscription status
curl -X GET http://localhost:3000/api/v1/subscriptions/status \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## 8. Production Checklist

### 8.1 Before Launch

- [ ] Replace test API keys with production keys
- [ ] Set `REVENUECAT_WEBHOOK_AUTH_KEY` in production environment
- [ ] Configure webhook URL to production domain
- [ ] Test all subscription flows in production mode
- [ ] Set up monitoring for webhook failures
- [ ] Test restore purchases on multiple devices
- [ ] Verify subscription renewal works correctly
- [ ] Test cancellation flow
- [ ] Test expired subscription handling
- [ ] Verify premium features are properly protected

### 8.2 App Store Submission

**iOS:**
- [ ] Add in-app purchase capabilities to app
- [ ] Submit products for review in App Store Connect
- [ ] Wait for product approval before app submission
- [ ] Test with TestFlight

**Android:**
- [ ] Configure billing in Google Play Console
- [ ] Add products in Google Play Console
- [ ] Test with internal testing track
- [ ] Submit for review

### 8.3 Monitoring

Set up alerts for:
- Webhook failures
- Subscription sync issues
- Payment failures
- Unusual cancellation rates

---

## 9. Common Issues & Troubleshooting

### Issue: Webhook not receiving events
- **Solution**: Check webhook URL is correct and accessible
- Verify webhook authorization key matches
- Check server logs for rejected requests

### Issue: User doesn't have premium after purchase
- **Solution**: Check webhook was received and processed
- Verify user ID matches between app and backend
- Check subscription status in database
- Call `/sync` endpoint to manually sync

### Issue: Restore purchases not working
- **Solution**: Ensure user ID is the same on new device
- Check RevenueCat dashboard for user's purchase history
- Verify entitlements are configured correctly

### Issue: Sandbox purchases not working
- **Solution**: Make sure using sandbox tester account
- Check product IDs match exactly
- Verify app is signed with correct provisioning profile

---

## 10. Support Resources

- **RevenueCat Documentation**: https://docs.revenuecat.com
- **RevenueCat Dashboard**: https://app.revenuecat.com
- **Support**: support@revenuecat.com
- **Community**: https://community.revenuecat.com

---

## Summary

You now have a complete RevenueCat integration that:
- ✅ Handles subscription purchases on mobile
- ✅ Receives webhook events from RevenueCat
- ✅ Updates user subscription status in database
- ✅ Protects premium routes with middleware
- ✅ Supports restore purchases
- ✅ Handles all subscription lifecycle events
- ✅ Works with both iOS and Android

**Next Steps:**
1. Set up RevenueCat dashboard with your apps
2. Create products in App Store Connect / Google Play Console
3. Configure offerings and entitlements
4. Test with sandbox accounts
5. Deploy to production when ready!
