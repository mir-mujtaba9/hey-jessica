import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Questionnaire from '../models/questionnaire.js';
import QuestionnaireStep from '../models/questionnaireStep.js';
import QuestionOption from '../models/questionOption.js';
import QuestionnaireSession from '../models/questionnaireSession.js';
import UserResponse from '../models/userResponse.js';
import { sendResponse } from '../util/utilities.js';
import { saveActionLog } from '../middlewares/common/actionLog.middleware.js';
import { CONSTANTS } from '../util/constants.js';

export const getOnboardingQuestionnaire = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        // 1. Find the active ONBOARDING questionnaire
        const questionnaire = await Questionnaire.findOne({
            type: 'ONBOARDING',
            isActive: true
        }).lean();

        if (!questionnaire) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Onboarding questionnaire not found',
                data: {},
            });
        }

        // 2. Fetch all steps, sorted by orderIndex
        const steps = await QuestionnaireStep.find({
            questionnaireId: questionnaire._id
        })
            .sort({ orderIndex: 1 })
            .lean();

        // 3. Fetch all options for these steps
        const stepIds = steps.map(step => step._id);
        const options = await QuestionOption.find({
            stepId: { $in: stepIds }
        }).lean();

        // 4. Map options to their respective steps
        const stepsWithOptions = steps.map(step => {
            return {
                ...step,
                options: options.filter(opt => opt.stepId.toString() === step._id.toString())
            };
        });

        // 5. Return the structured data
        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Questionnaire fetched successfully',
            data: {
                questionnaire: {
                    _id: questionnaire._id,
                    title: questionnaire.title,
                    type: questionnaire.type
                },
                steps: stepsWithOptions
            },
        });

    } catch (err) {
        next(err);
    }
};

export const submitQuestionnaire = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
        const userId = req.user._id;
        const { questionnaireId, answers } = req.body;
        // answers: [{ stepId, selectedOptionId, textValue, numericValue }]

        if (!mongoose.Types.ObjectId.isValid(questionnaireId) || !Array.isArray(answers)) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid request data',
                data: {},
            });
        }

        // 1. Create a Session Record
        const questionnaireSession = await new QuestionnaireSession({
            userId,
            questionnaireId,
            status: 'COMPLETED',
            completedAt: new Date()
        }).save({ session });

        // 2. Prepare User Response records
        const responseDocs = answers.map((ans: any) => ({
            sessionId: questionnaireSession._id,
            stepId: ans.stepId,
            selectedOptionId: ans.selectedOptionId || null,
            textValue: ans.textValue || null,
            numericValue: ans.numericValue || null
        }));

        if (responseDocs.length > 0) {
            await UserResponse.insertMany(responseDocs, { session });
        }

        // 3. Log Action
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.questionnaireSubmitted,
            userId: userId,
            details: { questionnaireId }
        });

        await session.commitTransaction();
        session.endSession();

        // 4. (Future) Trigger AI Generation here...

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Questionnaire submitted successfully',
            data: { sessionId: questionnaireSession._id },
        });

    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        next(err);
    }
};
