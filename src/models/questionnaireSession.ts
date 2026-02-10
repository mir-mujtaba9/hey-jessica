import { Schema, model, ObjectId } from 'mongoose';

export interface IQuestionnaireSession {
    _id: ObjectId;
    userId: ObjectId;
    questionnaireId: ObjectId;
    status: string; // IN_PROGRESS, COMPLETED
    completedAt?: Date | null;
}

const questionnaireSessionSchema = new Schema<IQuestionnaireSession>(
    {
        userId: { type: Schema.Types.ObjectId, ref: 'users', required: true },
        questionnaireId: { type: Schema.Types.ObjectId, ref: 'questionnaires', required: true },
        status: { type: String, enum: ['IN_PROGRESS', 'COMPLETED'], default: 'IN_PROGRESS' },
        completedAt: { type: Date, default: null },
    },
    { timestamps: true }
);

const QuestionnaireSession = model<IQuestionnaireSession>('questionnaireSessions', questionnaireSessionSchema);

export default QuestionnaireSession;
