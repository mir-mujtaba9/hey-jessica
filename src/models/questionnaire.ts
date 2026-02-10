import { Schema, model, ObjectId } from 'mongoose';

export interface IQuestionnaire {
    _id: ObjectId;
    title: string;
    type: string; // ONBOARDING, CHECKIN
    isActive: boolean;
}

const questionnaireSchema = new Schema<IQuestionnaire>(
    {
        title: { type: String, required: true },
        type: { type: String, enum: ['ONBOARDING', 'CHECKIN'], required: true },
        isActive: { type: Boolean, default: true },
    },
    { timestamps: true }
);

const Questionnaire = model<IQuestionnaire>('questionnaires', questionnaireSchema);

export default Questionnaire;
