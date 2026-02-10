import { Schema, model, ObjectId } from 'mongoose';

export interface IUserResponse {
    _id: ObjectId;
    sessionId: ObjectId;
    stepId: ObjectId;
    selectedOptionId?: ObjectId | null;
    textValue?: string | null;
    numericValue?: number | null;
}

const userResponseSchema = new Schema<IUserResponse>(
    {
        sessionId: { type: Schema.Types.ObjectId, ref: 'questionnaireSessions', required: true },
        stepId: { type: Schema.Types.ObjectId, ref: 'questionnaireSteps', required: true },
        selectedOptionId: { type: Schema.Types.ObjectId, ref: 'questionOptions', default: null },
        textValue: { type: String, default: null },
        numericValue: { type: Number, default: null },
    },
    { timestamps: true }
);

const UserResponse = model<IUserResponse>('userResponses', userResponseSchema);

export default UserResponse;
