import { Schema, model, ObjectId } from 'mongoose';

export interface IBudgetLineItem {
    _id: ObjectId;
    budgetId: ObjectId;
    categoryId: ObjectId;
    name: string;
    goalAmount?: number;
    actualAmount?: number;
    lastUpdated?: Date;
}

const budgetLineItemSchema = new Schema<IBudgetLineItem>(
    {
        budgetId: { type: Schema.Types.ObjectId, ref: 'monthlyBudgets', required: true },
        categoryId: { type: Schema.Types.ObjectId, ref: 'budgetCategories', required: true },
        name: { type: String, required: true },
        goalAmount: { type: Number, default: 0 },
        actualAmount: { type: Number, default: 0 },
        lastUpdated: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

// Indexes for optimized queries
budgetLineItemSchema.index({ budgetId: 1, categoryId: 1 });
budgetLineItemSchema.index({ budgetId: 1 });

const BudgetLineItem = model<IBudgetLineItem>('budgetLineItems', budgetLineItemSchema);

export default BudgetLineItem;
