import { Schema, model, ObjectId } from 'mongoose';
import { hashPassword } from '../util/utilities.js';

export interface IUser {
    _id: ObjectId;
    name: string;
    email: string;
    password?: string;
    profileImage?: string;
    profileImageKey?: string;
    signupMethod: string; // 'email', 'google', 'apple'
    socialId?: string;

    // Email Verification
    isEmailVerified: boolean;
    emailVerificationToken?: string | null;
    recentEmailVerificationRequestedTime?: Date | null;
    recentEmailVerificationExpiryTime?: Date | null;

    // Password Reset
    passwordResetToken?: string | null;
    passwordResetExpiry?: Date | null;

    // Auth
    lastLoginTime?: Date;

    // Notification Settings
    emailNotifications: boolean;
    pushNotifications: boolean;
    smsNotifications: boolean;

    // Account Status
    isDeleted: boolean;
    deletedAt?: Date | null;

    // Onboarding Status
    hasOnboarded: boolean;

    // Subscription (Denormalized for quick access)
    subscriptionStatus: 'free' | 'active' | 'cancelled' | 'expired' | 'grace_period';
    subscriptionTier: 'free' | 'premium';
    revenueCatCustomerId?: string;
}

const userSchema = new Schema<IUser>(
    {
        name: { type: String, default: '' },
        email: { type: String, required: true, unique: true }, // Added unique
        password: { type: String },
        profileImage: { type: String },
        profileImageKey: { type: String, default: null },
        signupMethod: {
            type: String,
            enum: ['email', 'google', 'facebook', 'apple'],
            default: 'email',
        },
        isEmailVerified: { type: Boolean, default: false },
        emailVerificationToken: { type: String, default: null },
        recentEmailVerificationRequestedTime: { type: Date, default: null },
        recentEmailVerificationExpiryTime: { type: Date, default: null },

        passwordResetToken: { type: String, default: null },
        passwordResetExpiry: { type: Date, default: null },

        lastLoginTime: { type: Date, default: null },
        socialId: { type: String, default: null },

        // Notification Settings
        emailNotifications: { type: Boolean, default: true },
        pushNotifications: { type: Boolean, default: true },
        smsNotifications: { type: Boolean, default: false },

        // Account Status
        isDeleted: { type: Boolean, default: false },
        deletedAt: { type: Date, default: null },

        // Onboarding Status
        hasOnboarded: { type: Boolean, default: false },

        // Subscription 
        subscriptionStatus: {
            type: String,
            enum: ['free', 'active', 'cancelled', 'expired', 'grace_period'],
            default: 'free'
        },
        subscriptionTier: {
            type: String,
            enum: ['free', 'premium'],
            default: 'free'
        },
        revenueCatCustomerId: { type: String, default: null },
    },
    { timestamps: true }
);

userSchema.pre('save', function (next) {
    if (!this.isModified('password') || !this.password) {
        return next();
    }

    this.password = hashPassword(this.password);
    next();
});

const User = model<IUser>('users', userSchema);

export default User;
