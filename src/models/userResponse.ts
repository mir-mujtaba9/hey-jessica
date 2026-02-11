import { Schema, model, ObjectId } from 'mongoose';

export interface IUserResponse {
    _id: ObjectId;
    sessionId: ObjectId;
    questionnaireId: ObjectId;
    stepId: string;
    selectedOptionId?: string | null;
    textValue?: string | null;
    numericValue?: number | null;
}

const userResponseSchema = new Schema<IUserResponse>(
    {
        sessionId: { type: Schema.Types.ObjectId, ref: 'questionnaireSessions', required: true },
        questionnaireId: { type: Schema.Types.ObjectId, ref: 'questionnaires', required: true },
        stepId: { type: String, required: true },
        selectedOptionId: { type: String, default: null },
        textValue: { type: String, default: null },
        numericValue: { type: Number, default: null },
    },
    { timestamps: true }
);

const UserResponse = model<IUserResponse>('userResponses', userResponseSchema);

export default UserResponse;
