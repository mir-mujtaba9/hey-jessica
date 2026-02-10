import { Schema, model, ObjectId } from 'mongoose';

export interface IQuestionOption {
    _id: ObjectId;
    stepId: ObjectId;
    text: string;
    value?: number;
}

const questionOptionSchema = new Schema<IQuestionOption>(
    {
        stepId: { type: Schema.Types.ObjectId, ref: 'questionnaireSteps', required: true },
        text: { type: String, required: true },
        value: { type: Number, default: 0 },
    },
    { timestamps: true }
);

const QuestionOption = model<IQuestionOption>('questionOptions', questionOptionSchema);

export default QuestionOption;
