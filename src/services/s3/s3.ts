import {
    S3Client,
    PutObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
    DeleteObjectsCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { readFileSync } from 'fs';
import { extname } from 'path';
import { v4 as uuidv4 } from 'uuid';
// @ts-ignore
import mime from 'mime-types';

// ─────────────────────────────────────────────
// Client
// ─────────────────────────────────────────────

const client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    },
});

const BUCKET = process.env.AWS_BUCKET_NAME; // single reference — no scattered env calls

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

// S3 folder prefixes — extend as your app grows
export const S3_FOLDERS = {
    PROFILE_PICTURES: 'profile-pictures',
    VIDEOS: 'videos',
    DOCUMENTS: 'documents',
    THUMBNAILS: 'thumbnails',
} as const;

// Allowed MIME types per folder
const ALLOWED_MIME_TYPES: Record<string, string[]> = {
    [S3_FOLDERS.PROFILE_PICTURES]: ['image/jpeg', 'image/png', 'image/webp'],
    [S3_FOLDERS.VIDEOS]: ['video/mp4', 'video/quicktime', 'video/x-msvideo'],
    [S3_FOLDERS.DOCUMENTS]: ['application/pdf'],
    [S3_FOLDERS.THUMBNAILS]: ['image/jpeg', 'image/png', 'image/webp'],
};

// Max file sizes per folder (in bytes)
const MAX_FILE_SIZES: Record<string, number> = {
    [S3_FOLDERS.PROFILE_PICTURES]: 5 * 1024 * 1024,    // 5MB
    [S3_FOLDERS.VIDEOS]: 500 * 1024 * 1024,             // 500MB
    [S3_FOLDERS.DOCUMENTS]: 20 * 1024 * 1024,           // 20MB
    [S3_FOLDERS.THUMBNAILS]: 5 * 1024 * 1024,           // 5MB
};

// Signed URL expiry durations (in seconds)
const SIGNED_URL_EXPIRY = {
    UPLOAD: 300,    // 5 min — client must finish uploading within this window
    READ: 3600,     // 1 hour — how long a display link stays valid
} as const;

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

interface SignedUploadUrlResult {
    signedUrl: string;  // Client uses this to PUT the file directly to S3
    fileKey: string;    // Save this in your DB — used to retrieve the file later
}

interface ValidationResult {
    valid: boolean;
    error?: string;
}

// ─────────────────────────────────────────────
// Internal Helpers
// ─────────────────────────────────────────────

const validateUpload = (folder: string, mimeType: string, fileSize?: number): ValidationResult => {
    const allowedTypes = ALLOWED_MIME_TYPES[folder];

    if (allowedTypes && !allowedTypes.includes(mimeType)) {
        return {
            valid: false,
            error: `File type "${mimeType}" is not allowed in "${folder}". Allowed: ${allowedTypes.join(', ')}`,
        };
    }

    if (fileSize !== undefined) {
        const maxSize = MAX_FILE_SIZES[folder];
        if (maxSize && fileSize > maxSize) {
            return {
                valid: false,
                error: `File size ${(fileSize / 1024 / 1024).toFixed(2)}MB exceeds the ${maxSize / 1024 / 1024}MB limit for "${folder}"`,
            };
        }
    }

    return { valid: true };
};

// ─────────────────────────────────────────────
// 1. Generate Pre-Signed Upload URL
//    Client uploads directly to S3 — bypasses your server entirely.
//    Best for all user uploads, especially large videos.
//
//    Flow:
//      1. Client  →  POST /upload-url  { mimeType, fileSize }
//      2. Backend validates & returns  { signedUrl, fileKey }
//      3. Client  →  PUT signedUrl     (file goes straight to S3)
//      4. Client  →  POST /confirm     { fileKey }
//      5. Backend saves fileKey to DB
// ─────────────────────────────────────────────

export const getPresignedUploadUrl = async (
    folder: string,
    mimeType: string,
    fileSize?: number
): Promise<SignedUploadUrlResult> => {
    const validation = validateUpload(folder, mimeType, fileSize);
    if (!validation.valid) {
        throw new Error(validation.error);
    }

    const extension = mime.extension(mimeType) || 'bin';
    const fileKey = `${folder}/${uuidv4()}.${extension}`;

    const command = new PutObjectCommand({
        Bucket: BUCKET,
        Key: fileKey,
        ContentType: mimeType,
    });

    const signedUrl = await getSignedUrl(client, command, {
        expiresIn: SIGNED_URL_EXPIRY.UPLOAD,
    });

    return { signedUrl, fileKey };
};

// ─────────────────────────────────────────────
// 2. Generate Pre-Signed Read URL
//    Call this whenever you need to display an image or stream a video.
//    Never store these URLs in DB — they expire after 1 hour.
//    Always store the fileKey and generate a fresh URL on demand.
// ─────────────────────────────────────────────

export const getPresignedReadUrl = async (
    fileKey: string,
    expiresIn: number = SIGNED_URL_EXPIRY.READ
): Promise<string> => {
    if (!fileKey) throw new Error('fileKey is required');

    const command = new GetObjectCommand({
        Bucket: BUCKET,
        Key: fileKey,
    });

    return getSignedUrl(client, command, { expiresIn });
};

// ─────────────────────────────────────────────
// 2b. Resolve a usable URL for stored media
//     Returns a signed URL when the bucket is private.
//     Falls back to the saved URL (e.g., Google avatar) when no key exists.
// ─────────────────────────────────────────────

export const resolveFileUrl = async (
    fileKey?: string | null,
    fallbackUrl?: string | null,
    expiresIn: number = SIGNED_URL_EXPIRY.READ
): Promise<{ fileKey: string | null; url: string | null }> => {
    if (!fileKey) {
        return {
            fileKey: null,
            url: fallbackUrl || null,
        };
    }

    try {
        const signedUrl = await getPresignedReadUrl(fileKey, expiresIn);
        return {
            fileKey,
            url: signedUrl,
        };
    } catch (err) {
        console.error('[S3] resolveFileUrl failed:', err);
        return {
            fileKey,
            url: fallbackUrl || null,
        };
    }
};

// ─────────────────────────────────────────────
// 3. Server-Side Upload
//    Use when YOUR SERVER generates a file and needs to push it to S3.
//    e.g. generated PDF reports, processed thumbnails, exports.
//    Not for user uploads — use getPresignedUploadUrl for those.
// ─────────────────────────────────────────────

export const uploadFileToS3 = async (
    filePath: string,
    folder: string,
    customKey?: string
): Promise<string | null> => {
    try {
        const fileContent = readFileSync(filePath);
        const contentType = mime.lookup(extname(filePath)) || 'application/octet-stream';
        const fileKey = customKey || `${folder}/${uuidv4()}${extname(filePath)}`;

        const command = new PutObjectCommand({
            Bucket: BUCKET,
            Key: fileKey,
            Body: fileContent,
            ContentType: contentType,
        });

        await client.send(command);
        return fileKey; // Caller saves this to DB
    } catch (err) {
        console.error('[S3] uploadFileToS3 failed:', err);
        return null;
    }
};

// ─────────────────────────────────────────────
// 4. Delete a Single File
//    Always pass the S3 key, not a full URL.
// ─────────────────────────────────────────────

export const deleteFile = async (fileKey: string): Promise<boolean> => {
    try {
        const command = new DeleteObjectCommand({
            Bucket: BUCKET,
            Key: fileKey,
        });

        await client.send(command);
        console.log(`[S3] Deleted: ${fileKey}`);
        return true;
    } catch (err) {
        console.error('[S3] deleteFile failed:', err);
        return false;
    }
};

// ─────────────────────────────────────────────
// 5. Bulk Delete Files
//    Pass an array of S3 keys.
//    e.g. clean up everything when a user deletes their account.
// ─────────────────────────────────────────────

export const deleteFiles = async (fileKeys: string[]): Promise<boolean> => {
    if (!fileKeys.length) return true;

    try {
        const command = new DeleteObjectsCommand({
            Bucket: BUCKET,
            Delete: {
                Objects: fileKeys.map((Key) => ({ Key })),
            },
        });

        const result = await client.send(command);
        console.log(`[S3] Bulk deleted ${fileKeys.length} files`, result.Deleted);
        return true;
    } catch (err) {
        console.error('[S3] deleteFiles failed:', err);
        return false;
    }
};