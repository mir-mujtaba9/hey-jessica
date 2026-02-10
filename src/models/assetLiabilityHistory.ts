import { Schema, model, ObjectId } from 'mongoose';

export interface IAssetLiabilityHistory {
    _id: ObjectId;
    itemId: ObjectId;
    value: number;
    date: Date;
}

const assetLiabilityHistorySchema = new Schema<IAssetLiabilityHistory>(
    {
        itemId: { type: Schema.Types.ObjectId, ref: 'assetLiabilityItems', required: true },
        value: { type: Number, required: true },
        date: { type: Date, required: true },
    },
    { timestamps: true }
);

const AssetLiabilityHistory = model<IAssetLiabilityHistory>('assetLiabilityHistories', assetLiabilityHistorySchema);

export default AssetLiabilityHistory;
