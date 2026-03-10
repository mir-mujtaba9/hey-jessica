# Google OAuth Integration Guide

This guide explains how to set up and use Google OAuth authentication (Token Verification Flow) for the Her Financial Journey backend.

## Overview

The frontend handles Google Sign-In using Google's SDK and sends the ID token to your backend for verification. This is the modern, recommended approach for SPAs and mobile applications.

## Setup Instructions

### 1. Create Google OAuth Credentials

1. Go to the [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Navigate to **APIs & Services > Credentials**
4. Click **Create Credentials > OAuth 2.0 Client ID**
5. Configure the OAuth consent screen if you haven't already:
   - Add app name, user support email, and developer contact
   - Add scopes: `email` and `profile`
   - Add test users (for development)
6. Select **Web application** as the application type
7. Add authorized JavaScript origins:
   - Development: `http://localhost:3000`
   - Production: `https://your-frontend-domain.com`
8. Copy the **Client ID**

**Note:** You do NOT need to add redirect URIs for the token verification flow.

### 2. Configure Environment Variables

Add the following variable to your `.env` file:

```env
# Google OAuth Configuration
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
```

That's it! You only need the Client ID for token verification.

## Method 1: Token Verification Flow (Recommended) ⭐

This is the recommended approach for SPAs (React, Vue, Angular) and mobile apps.

### How It Works
1. Frontend uses Google Sign-In SDK to authenticate user
2. Frontend receives a Google ID token
3. Frontend sends the ID token to your backend
4. Backend verifies the token with Google (requires only CLIENT_ID)
5. Backend creates/logs in the user and returns JWT tokens

### Frontend Implementation

#### Step 1: Install Google Sign-In Library

**For React:**
```bash
npm install @react-oauth/google
```

#### Step 2: Configure Google Provider

```jsx
// App.jsx or main entry file
import { GoogleOAuthProvider } from '@react-oauth/google';

function App() {
  return (
    <GoogleOAuthProvider clientId="your-google-client-id.apps.googleusercontent.com">
      {/* Your app components */}
    </GoogleOAuthProvider>
  );
}
```

#### Step 3: Implement Google Sign-In Button

```jsx
import { GoogleLogin } from '@react-oauth/google';
import axios from 'axios';

function LoginPage() {
  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      // Send the ID token to your backend
      const response = await axios.post(
        'http://localhost:5000/api/auth/google/token',
        {
          idToken: credentialResponse.credential
        }
      );

      const { user, accessToken, refreshToken, isNewUser } = response.data.data;

      // Store tokens
      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('refreshToken', refreshToken);

      // Handle navigation
      if (user.hasOnboarded) {
        window.location.href = '/dashboard';
      } else {
        window.location.href = '/onboarding';
      }

      console.log(isNewUser ? 'New account created!' : 'Welcome back!');
    } catch (error) {
      console.error('Login failed:', error.response?.data?.message);
    }
  };

  const handleGoogleError = () => {
    console.error('Google Sign-In failed');
  };

  return (
    <div>
      <h1>Login</h1>
      <GoogleLogin
        onSuccess={handleGoogleSuccess}
        onError={handleGoogleError}
        text="signin_with"
        theme="filled_blue"
      />
    </div>
  );
}
```

### Backend API Endpoint

**Endpoint:** `POST /api/auth/google/token`

**Request Body:**
```json
{
  "idToken": "eyJhbGciOiJSUzI1NiIsImtpZCI6IjZmNzI1NDEwMWY1N..."
}
```

**Success Response (200):**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "_id": "user_id",
      "name": "John Doe",
      "email": "john@example.com",
      "profileImage": "https://...",
      "hasOnboarded": false,
      "isEmailVerified": true
    },
    "isNewUser": false,
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc..."
  }
}
```

**Error Response (401):**
```json
{
  "success": false,
  "message": "Invalid Google token",
  "data": {}
}
```

**Error Response (400) - Email Already Registered:**
```json
{
  "success": false,
  "message": "An account with this email already exists. Please login using your email and password.",
  "data": {}
}
```

---

## How The Flow Works

```
Frontend                  Google                  Your Backend
   |                        |                          |
   |--[1. User clicks]----> |                          |
   |    "Sign in with       |                          |
   |     Google"            |                          |
   |                        |                          |
   |<--[2. Google SDK]------|                          |
   |    returns ID token    |                          |
   |                        |                          |
   |--[3. Send ID token]----------------------->[Verify]
   |    POST /api/auth/google/token               with 
   |    { idToken: "..." }                     CLIENT_ID
   |                                                 |
   |<--[4. Return JWT tokens]------------------[Create/
   |    { accessToken, refreshToken, user }     Login]
```

### New User Registration via Google
1. User clicks "Sign in with Google" on frontend
2. Google SDK handles OAuth and returns an ID token to the frontend
3. Frontend sends ID token to backend (`POST /api/auth/google/token`)
4. Backend verifies token with Google
5. Backend creates a new user account with:
   - `signupMethod: 'google'`
   - `socialId: [Google Profile ID]`
   - `isEmailVerified: true` (Google emails are pre-verified)
   - `hasOnboarded: false`
6. Backend generates JWT tokens
7. Frontend receives tokens and user data
8. Frontend stores tokens and redirects to onboarding or dashboard

### Existing User Login via Google
1. Same flow as above
2. Backend finds existing user by `socialId` and `signupMethod: 'google'`
3. Backend generates new JWT tokens
4. Frontend receives tokens and redirects user

### Account Linking Prevention
If a user tries to sign in with Google using an email that's already registered via email/password:
- The system will prevent automatic account linking
- Backend returns a 400 error
- Frontend should display: "An account with this email already exists. Please login using your email and password."

---

## Advantages of This Approach

- ✅ **Better UX**: No page redirects, smooth single-page experience
- ✅ **Mobile Friendly**: Works seamlessly on mobile apps (React Native, Flutter, etc.)
- ✅ **Simpler Backend**: Only requires CLIENT_ID (no need for CLIENT_SECRET)
- ✅ **Frontend Control**: Frontend has full control over the OAuth flow and UI
- ✅ **Better Error Handling**: Easier to implement error handling and user feedback
- ✅ **Secure**: Google verifies the token, no secret keys in frontend

---

## Security Considerations

1. **Token Verification**: Always verify the Google ID token on your backend - never trust tokens from the frontend without verification
2. **HTTPS Required in Production**: Always use HTTPS for your API in production
3. **Secure Token Storage**: Store JWT tokens securely on the frontend (consider HttpOnly cookies)
4. **CORS Configuration**: Ensure your CORS settings allow your frontend domain
5. **Refresh Token Rotation**: Implement token refresh logic for long-term sessions
6. **Environment Variables**: Never commit your `GOOGLE_CLIENT_ID` to version control

---

## Testing

### Test the Google Login Flow
1. Start your backend server: `npm run dev`
2. Open your frontend application
3. Click the Google Sign-In button
4. Complete the Google OAuth flow
5. Verify you receive tokens and are logged in

### Testing Tips
- Use test users added in Google Cloud Console during development
- Check browser console for any errors
- Monitor backend logs for token verification issues
- Test with different Google accounts
- Test the "email already exists" scenario

---

## Troubleshooting

### "Invalid Google token" Error
- Verify your `GOOGLE_CLIENT_ID` is correct in `.env`
- Ensure the token is being sent correctly from frontend
- Check that the client ID in frontend matches the backend
- Make sure the token hasn't expired (they expire quickly)

### User Not Created
- Check MongoDB connection
- Verify environment variables are loaded correctly (`console.log(process.env.GOOGLE_CLIENT_ID)`)
- Check backend logs for errors
- Ensure the User model and database are properly configured

### CORS Errors
- Add your frontend URL to CORS configuration in `app.ts`
- Ensure your frontend is running on the expected port

### Email Already Exists Error
- This is expected behavior when a user tries to sign in with Google using an email already registered via email/password
- Inform the user they should use their email/password to login

---

## Production Deployment

Before deploying to production:

1. **Update Google Cloud Console**:
   - Add production domain to authorized JavaScript origins
   - Example: `https://yourapp.com`

2. **Update Environment Variables**:
   ```env
   GOOGLE_CLIENT_ID=your-production-client-id.apps.googleusercontent.com
   ```

3. **Enable HTTPS**: Ensure your API server uses HTTPS in production

4. **Update CORS Settings**: Configure CORS to allow your production frontend domain

5. **Test Thoroughly**: Test the complete Google login flow in production environment

---

## Additional Resources

- [Google Sign-In JavaScript Client](https://developers.google.com/identity/gsi/web/guides/overview)
- [Google Auth Library Documentation](https://github.com/googleapis/google-auth-library-nodejs)
- [@react-oauth/google Documentation](https://www.npmjs.com/package/@react-oauth/google)
- [JWT Best Practices](https://tools.ietf.org/html/rfc8725)
- [OAuth 2.0 Security Best Practices](https://datatracker.ietf.org/doc/html/draft-ietf-oauth-security-topics)
