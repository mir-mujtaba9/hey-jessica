import { Schema, model } from 'mongoose';

export interface IFeedback {
    userId: Schema.Types.ObjectId;
    feedback: string;
    createdAt: Date;
}

const feedbackSchema = new Schema<IFeedback>(
    {
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        feedback: {
            type: String,
            required: true,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);

// Index for fetching user's feedback history
feedbackSchema.index({ userId: 1, createdAt: -1 });

const Feedback = model<IFeedback>('Feedback', feedbackSchema);

export default Feedback;
