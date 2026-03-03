import { Storage } from '@google-cloud/storage';
import { GCP_CONFIG } from '../../config/google-cloud.js';

const storage = new Storage({
    projectId: GCP_CONFIG.projectId,
});

const bucket = storage.bucket(GCP_CONFIG.gcs.bucketName);

/**
 * Upload an audio buffer to Google Cloud Storage.
 * Returns the GCS URI (gs://...) and the public URL.
 */
export const uploadAudioToGCS = async (
    buffer: Buffer,
    filename: string,
    contentType: string
): Promise<{ gcsUri: string; publicUrl: string }> => {
    const filePath = `${GCP_CONFIG.gcs.audioFolder}/${Date.now()}-${filename}`;
    const file = bucket.file(filePath);

    await file.save(buffer, {
        metadata: {
            contentType: contentType,
        },
        resumable: false,
    });

    const gcsUri = `gs://${GCP_CONFIG.gcs.bucketName}/${filePath}`;
    const publicUrl = `https://storage.googleapis.com/${GCP_CONFIG.gcs.bucketName}/${filePath}`;

    return { gcsUri, publicUrl };
};

/**
 * Delete an audio file from Google Cloud Storage by its public URL.
 */
export const deleteAudioFromGCS = async (publicUrl: string): Promise<void> => {
    const urlObj = new URL(publicUrl);
    // Remove the leading '/' and bucket name from the path
    const filePath = urlObj.pathname.split('/').slice(2).join('/');
    const file = bucket.file(filePath);

    await file.delete();
};

/**
 * Generate a signed read URL for a GCS file (temporary access).
 */
export const getGCSSignedReadUrl = async (
    publicUrl: string,
    expiresInMinutes: number = 60
): Promise<string> => {
    const urlObj = new URL(publicUrl);
    const filePath = urlObj.pathname.split('/').slice(2).join('/');
    const file = bucket.file(filePath);

    const [signedUrl] = await file.getSignedUrl({
        action: 'read',
        expires: Date.now() + expiresInMinutes * 60 * 1000,
    });

    return signedUrl;
};