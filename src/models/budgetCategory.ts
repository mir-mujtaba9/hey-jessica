import { Schema, model, ObjectId } from 'mongoose';

export interface IBudgetCategory {
    _id: ObjectId;
    name: string;
    type: string; // INCOME, EXPENSE
    isSystemDefault?: boolean;
}

const budgetCategorySchema = new Schema<IBudgetCategory>(
    {
        name: { type: String, required: true },
        type: { type: String, enum: ['INCOME', 'EXPENSE'], required: true },
        isSystemDefault: { type: Boolean, default: false },
    },
    { timestamps: true }
);

const BudgetCategory = model<IBudgetCategory>('budgetCategories', budgetCategorySchema);

export default BudgetCategory;
