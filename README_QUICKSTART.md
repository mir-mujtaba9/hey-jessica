# 🚀 RevenueCat Integration - Quick Start Guide

## ✅ Implementation Complete!

Your backend is now fully integrated with RevenueCat for in-app purchases and subscriptions.

---

## 📁 Files Created/Modified

### **New Files:**
1. ✅ `src/models/subscription.ts` - Subscription data model
2. ✅ `src/services/revenuecat/revenuecat.service.ts` - RevenueCat API service
3. ✅ `src/controllers/subscription.controller.ts` - Subscription endpoints
4. ✅ `src/middlewares/subscription/subscription.middleware.ts` - Route protection
5. ✅ `src/routes/subscription.routes.ts` - Subscription routes
6. ✅ `.env.example` - Environment variables template
7. ✅ `REVENUECAT_INTEGRATION.md` - Complete documentation
8. ✅ `SUBSCRIPTION_MIDDLEWARE_EXAMPLES.ts` - Usage examples
9. ✅ `MOBILE_INTEGRATION_GUIDE.tsx` - React Native guide

### **Modified Files:**
1. ✅ `src/models/user.ts` - Added subscription fields
2. ✅ `src/routes/base.routes.ts` - Added subscription routes
3. ✅ `src/validators/schemas.ts` - Added webhook validation
4. ✅ `src/types/express/index.d.ts` - Added subscription types

---

## 🎯 Your Subscription Configuration

### **Tiers:**
- **Free:** Default for all users (no payment required)
- **Premium:** Paid subscription ($9.99/month, $79.99/year, or $99.99 lifetime)

### **Products:**
| Product ID | Price | Billing Cycle |
|------------|-------|---------------|
| `rc_monthly` | $9.99 | Monthly |
| `rc_annual` | $79.99 | Yearly |
| `rc_lifetime` | $99.99 | One-time |

### **Entitlement:**
- `premium` - Unlocked by any of the three products

---

## 🔧 Next Steps to Go Live

### 1️⃣ **Set Up Environment Variables**

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

Update these values:
```env
REVENUECAT_SECRET_KEY=sk_UowsGOzAmeySDKztXGfDlCIZrAhTV
REVENUECAT_PUBLIC_KEY_IOS=test_UFlsFKuoHlxzyeizkKtgUzBNIFw
REVENUECAT_PUBLIC_KEY_ANDROID=test_UFlsFKuoHlxzyeizkKtgUzBNIFw
```

### 2️⃣ **Test the Backend**

Start your server:
```bash
npm run dev
```

Test endpoints:
```bash
# Health check
curl http://localhost:3000/

# Get subscription status (requires auth)
curl http://localhost:3000/api/v1/subscriptions/status \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 3️⃣ **Configure RevenueCat Dashboard**

1. **Create account:** https://app.revenuecat.com
2. **Add your app:**
   - iOS: Enter Bundle ID
   - Android: Enter Package Name
3. **Create products:** `rc_monthly`, `rc_annual`, `rc_lifetime`
4. **Create entitlement:** `premium`
5. **Create offering:** `default` with all three products
6. **Set up webhook:**
   - URL: `https://your-api.com/api/v1/subscriptions/webhook`
   - Events: Select all

### 4️⃣ **Integrate Mobile App**

See `MOBILE_INTEGRATION_GUIDE.tsx` for complete React Native integration code.

Quick setup:
```bash
npm install react-native-purchases
cd ios && pod install
```

### 5️⃣ **Protect Your Routes**

Add subscription middleware to premium routes:

```typescript
import { requireActiveSubscription } from './middlewares/subscription/subscription.middleware.js';

// Premium-only route
router.post('/financial/ai-insights', 
  authenticate, 
  requireActiveSubscription,  // ← Add this
  getAIInsights
);
```

See `SUBSCRIPTION_MIDDLEWARE_EXAMPLES.ts` for more examples.

---

## 📚 Documentation Files

| File | Purpose |
|------|---------|
| **REVENUECAT_INTEGRATION.md** | Complete integration guide with setup, testing, and production checklist |
| **SUBSCRIPTION_MIDDLEWARE_EXAMPLES.ts** | Code examples for protecting routes |
| **MOBILE_INTEGRATION_GUIDE.tsx** | React Native implementation guide |
| **README_QUICKSTART.md** | This file - quick reference |

---

## 🔐 API Endpoints

All subscription endpoints are under `/api/v1/subscriptions`:

| Method | Endpoint | Auth Required | Description |
|--------|----------|---------------|-------------|
| GET | `/status` | ✅ | Get user's subscription status |
| POST | `/sync` | ✅ | Sync subscription with RevenueCat |
| GET | `/history` | ✅ | Get subscription history |
| POST | `/webhook` | ❌ | RevenueCat webhook (internal) |

---

## 🛡️ Middleware Options

### 1. `requireActiveSubscription`
**Blocks free users** - Only allows premium subscribers
```typescript
router.get('/premium-feature', authenticate, requireActiveSubscription, handler);
```

### 2. `checkSubscription`
**Doesn't block** - Adds subscription info to request
```typescript
router.get('/feature', authenticate, checkSubscription, handler);
// Access via: req.hasPremium, req.subscription
```

### 3. `requireSubscriptionTier(['premium'])`
**Requires specific tier** - For multiple subscription tiers
```typescript
router.get('/feature', authenticate, requireSubscriptionTier(['premium']), handler);
```

### 4. `requireEntitlement('premium')`
**Requires entitlement** - Checks RevenueCat entitlement directly
```typescript
router.get('/feature', authenticate, requireEntitlement('premium'), handler);
```

---

## 🧪 Testing Guide

### Test with cURL:

```bash
# 1. Login to get token
TOKEN=$(curl -X POST http://localhost:3000/api/v1/user/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"YourPassword123!"}' \
  | jq -r '.data.token')

# 2. Check subscription status
curl http://localhost:3000/api/v1/subscriptions/status \
  -H "Authorization: Bearer $TOKEN"

# 3. Test webhook (simulate RevenueCat event)
curl -X POST http://localhost:3000/api/v1/subscriptions/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "api_version": "1.0",
    "event": {
      "id": "test-123",
      "type": "INITIAL_PURCHASE",
      "app_user_id": "USER_ID_HERE",
      "product_id": "rc_monthly",
      "purchased_at_ms": 1709510400000,
      "expiration_at_ms": 1712188800000,
      "store": "app_store",
      "entitlement_ids": ["premium"]
    }
  }'
```

---

## 🎨 User Journey Flow

```
1. User signs up → Free tier (default)
   
2. User views premium feature → Paywall shown
   
3. User opens subscription screen → Sees 3 options:
   - Monthly: $9.99/month
   - Yearly: $79.99/year (Save 33%)
   - Lifetime: $99.99 (Best Value!)
   
4. User purchases → RevenueCat processes payment
   
5. Webhook fires → Backend updates database
   
6. User gains instant access → Premium features unlocked
   
7. Auto-renewal → Subscription renews automatically
   
8. Cancellation → User keeps access until period ends
```

---

## ⚠️ Important Notes

### **User ID Mapping**
- ⚠️ CRITICAL: Use **backend user._id** as RevenueCat **appUserID**
- This ensures perfect sync between your database and RevenueCat

```typescript
// Mobile app initialization
Purchases.configure({
  apiKey: 'YOUR_KEY',
  appUserID: user._id  // ← Use backend user ID
});
```

### **Webhook Signature**
- For production, set `REVENUECAT_WEBHOOK_AUTH_KEY`
- This verifies webhook requests are actually from RevenueCat
- Leave empty in development to skip verification

### **Environment**
- Keys starting with `test_` are sandbox/test keys
- Replace with production keys before App Store/Play Store release

---

## 🐛 Troubleshooting

### **Issue:** Webhook not receiving events
**Solution:** 
- Check webhook URL is publicly accessible
- Use ngrok for local testing: `ngrok http 3000`
- Verify webhook is configured in RevenueCat dashboard

### **Issue:** User doesn't have premium after purchase
**Solution:**
- Check webhook was received (check server logs)
- Verify user ID is the same in app and backend
- Call `/sync` endpoint to manually sync

### **Issue:** "Premium subscription required" error
**Solution:**
- User doesn't have active subscription
- Verify subscription in RevenueCat dashboard
- Check database subscription status

---

## 📞 Support & Resources

- **RevenueCat Docs:** https://docs.revenuecat.com
- **Dashboard:** https://app.revenuecat.com
- **Slack Community:** https://community.revenuecat.com

---

## ✨ What's Implemented

✅ Complete subscription data model  
✅ RevenueCat API service with all methods  
✅ Webhook handler for all events  
✅ Route protection middleware  
✅ Subscription status endpoints  
✅ Sync/restore functionality  
✅ Subscription history tracking  
✅ TypeScript types  
✅ Validation schemas  
✅ Complete documentation  
✅ Mobile integration examples  
✅ Error handling  
✅ Idempotency (duplicate event prevention)  

---




