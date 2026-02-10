import { Schema, model, ObjectId } from 'mongoose';

export interface IMonthlyBudget {
    _id: ObjectId;
    userId: ObjectId;
    month: number;
    year: number;
    totalIncomeGoal?: number;
    totalIncomeActual?: number;
    totalExpenseGoal?: number;
    totalExpenseActual?: number;
}

const monthlyBudgetSchema = new Schema<IMonthlyBudget>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'users', required: true },
        month: { type: Number, required: true },
        year: { type: Number, required: true },
        totalIncomeGoal: { type: Number, default: 0 },
        totalIncomeActual: { type: Number, default: 0 },
        totalExpenseGoal: { type: Number, default: 0 },
        totalExpenseActual: { type: Number, default: 0 },
    },
    { timestamps: true }
);

const MonthlyBudget = model<IMonthlyBudget>('monthlyBudgets', monthlyBudgetSchema);

export default MonthlyBudget;
