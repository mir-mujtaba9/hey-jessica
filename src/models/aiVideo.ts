import { Schema, model, ObjectId } from 'mongoose';

export interface IAIVideo {
    _id: ObjectId;
    userId: ObjectId;
    sessionId?: ObjectId | null;
    videoUrl: string;
    description?: string;
    title?: string;
    isWatched?: boolean;
    generatedAt?: Date;
}

const aiVideoSchema = new Schema<IAIVideo>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'users', required: true },
        sessionId: { type: Schema.Types.ObjectId, ref: 'questionnaireSessions', default: null, unique: false },
        videoUrl: { type: String, required: true },
        description: { type: String, default: '' },
        title: { type: String, default: '' },
        isWatched: { type: Boolean, default: false },
        generatedAt: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

const AIVideo = model<IAIVideo>('aiVideos', aiVideoSchema);

export default AIVideo;
