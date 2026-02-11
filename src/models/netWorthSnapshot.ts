import { Schema, model, ObjectId } from 'mongoose';

export interface INetWorthSnapshot {
    _id: ObjectId;
    userId: ObjectId;
    date: Date;
    totalAssets: number;
    totalLiabilities: number;
    netWorth: number;
}

const netWorthSnapshotSchema = new Schema<INetWorthSnapshot>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'users', required: true },
        date: { type: Date, required: true },
        totalAssets: { type: Number, default: 0 },
        totalLiabilities: { type: Number, default: 0 },
        netWorth: { type: Number, default: 0 },
    },
    { timestamps: true }
);

// Indexes
// Unique index to ensure one snapshot per user per month
netWorthSnapshotSchema.index({ userId: 1, date: -1 }, { unique: true });

const NetWorthSnapshot = model<INetWorthSnapshot>('netWorthSnapshots', netWorthSnapshotSchema);

export default NetWorthSnapshot;
