import { Schema, model, ObjectId } from 'mongoose';

export interface IQuestionnaireStep {
    _id: ObjectId;
    questionnaireId: ObjectId;
    type: string; // QUESTION, DATA_INPUT
    promptText: string;
    orderIndex: number;
    relatedFinancialField?: string | null;
}

const questionnaireStepSchema = new Schema<IQuestionnaireStep>(
    {
        questionnaireId: { type: Schema.Types.ObjectId, ref: 'questionnaires', required: true },
        type: { type: String, enum: ['QUESTION', 'DATA_INPUT'], required: true },
        promptText: { type: String, required: true },
        orderIndex: { type: Number, default: 0 },
        relatedFinancialField: { type: String, default: null },
    },
    { timestamps: true }
);

const QuestionnaireStep = model<IQuestionnaireStep>('questionnaireSteps', questionnaireStepSchema);

export default QuestionnaireStep;
