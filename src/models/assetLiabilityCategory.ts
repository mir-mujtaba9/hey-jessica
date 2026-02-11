import { Schema, model, ObjectId } from 'mongoose';

export interface IAssetLiabilityCategory {
    _id: ObjectId;
    name: string;
    type: string; // ASSET, LIABILITY
    parentId?: ObjectId | null;
    isSystemDefault?: boolean;
}

const assetLiabilityCategorySchema = new Schema<IAssetLiabilityCategory>(
    {
        name: { type: String, required: true },
        type: { type: String, enum: ['ASSET', 'LIABILITY'], required: true },
        parentId: { type: Schema.Types.ObjectId, ref: 'assetLiabilityCategories', default: null },
        isSystemDefault: { type: Boolean, default: false },
    },
    { timestamps: true }
);

// Indexes for optimized category queries
assetLiabilityCategorySchema.index({ type: 1, parentId: 1 });
assetLiabilityCategorySchema.index({ parentId: 1 });

const AssetLiabilityCategory = model<IAssetLiabilityCategory>('assetLiabilityCategories', assetLiabilityCategorySchema);

export default AssetLiabilityCategory;
