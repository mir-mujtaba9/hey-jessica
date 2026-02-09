import { Schema, model, ObjectId } from 'mongoose';
import { hashPassword } from '../util/utilities.js';

export interface IUser {
    _id: ObjectId;
    firstName: string;
    lastName: string;
    email: string;
    password?: string;
    profileImage?: string;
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
    refreshToken?: string; // If storing refresh token in DB, although reference seemed to issue it without storing unless revoked? 
    // Reference user.ts didn't have refreshToken field. It had pixelAccessToken etc.
    // I'll stick to reference: it didn't seem to store refresh token in user model, but signed it.
    // Wait, reference user.ts had:
    // emailVerificationToken
    // recentEmailVerificationRequestedTime
    // recentEmailVerificationExpiryTime
}

const userSchema = new Schema<IUser>(
    {
        firstName: { type: String, default: '' },
        lastName: { type: String, default: '' },
        email: { type: String, required: true, unique: true }, // Added unique
        password: { type: String },
        profileImage: { type: String },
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
        socialId: { type: String, default: null }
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
