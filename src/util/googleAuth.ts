import { OAuth2Client } from 'google-auth-library';

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

interface GoogleTokenPayload {
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    sub?: string; // Google user ID
}

/**
 * Verifies a Google ID token and returns the payload
 * @param token - The Google ID token from the frontend
 * @returns The verified token payload or null if invalid
 */
export async function verifyGoogleToken(token: string): Promise<GoogleTokenPayload | null> {
    try {
        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });
        
        const payload = ticket.getPayload();
        
        if (!payload) {
            return null;
        }

        return {
            email: payload.email,
            email_verified: payload.email_verified,
            name: payload.name,
            picture: payload.picture,
            sub: payload.sub, // Google's unique user ID
        };
    } catch (error) {
        console.error('Error verifying Google token:', error);
        return null;
    }
}
