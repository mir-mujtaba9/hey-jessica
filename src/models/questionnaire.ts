import { Schema, model, ObjectId } from 'mongoose';

export interface IQuestionOption {
    _id: string;
    optionIndex: number;
    text: string;
    value?: number;
}

export interface IQuestionnaireStep {
    _id: string;
    stepIndex: number;
    type: 'QUESTION' | 'DATA_INPUT';
    heading: string;
    promptText: string;
    relatedFinancialField?: string | null;
    options?: IQuestionOption[];
}

export interface IQuestionnaire {
    _id: ObjectId;
    title: string;
    type: 'ONBOARDING' | 'CHECKIN';
    isActive: boolean;
    steps: IQuestionnaireStep[];
    createdAt: Date;
    updatedAt: Date;
}

const questionOptionSchema = new Schema<IQuestionOption>(
    {
        _id: { type: String, required: true },
        optionIndex: { type: Number, required: true },
        text: { type: String, required: true },
        value: { type: Number, default: 0 },
    },
    { _id: false }
);

const questionnaireStepSchema = new Schema<IQuestionnaireStep>(
    {
        _id: { type: String, required: true },
        stepIndex: { type: Number, required: true },
        type: { type: String, enum: ['QUESTION', 'DATA_INPUT'], required: true },
        heading: { type: String, required: true },
        promptText: { type: String, required: true },
        relatedFinancialField: { type: String, default: null },
        options: { type: [questionOptionSchema], default: undefined },
    },
    { _id: false }
);

const questionnaireSchema = new Schema<IQuestionnaire>(
    {
        title: { type: String, required: true },
        type: { type: String, enum: ['ONBOARDING', 'CHECKIN'], required: true },
        isActive: { type: Boolean, default: true },
        steps: { type: [questionnaireStepSchema], required: true },
    },
    { timestamps: true }
);

const Questionnaire = model<IQuestionnaire>('questionnaires', questionnaireSchema);

export default Questionnaire;
