import { Schema, model, ObjectId } from 'mongoose';

export interface IAssetLiabilityItem {
    _id: ObjectId;
    userId: ObjectId;
    categoryId: ObjectId;
    name: string;
    value: number;
    currency?: string;
    lastUpdated?: Date;
}

const assetLiabilityItemSchema = new Schema<IAssetLiabilityItem>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'users', required: true },
        categoryId: { type: Schema.Types.ObjectId, ref: 'assetLiabilityCategories', required: true },
        name: { type: String, required: true },
        value: { type: Number, default: 0 },
        currency: { type: String, default: 'USD' },
        lastUpdated: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

// Indexes
assetLiabilityItemSchema.index({ userId: 1, categoryId: 1 });
assetLiabilityItemSchema.index({ userId: 1, lastUpdated: -1 });

const AssetLiabilityItem = model<IAssetLiabilityItem>('assetLiabilityItems', assetLiabilityItemSchema);

export default AssetLiabilityItem;
