import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Questionnaire from '../models/questionnaire.js';
import QuestionnaireSession from '../models/questionnaireSession.js';
import UserResponse from '../models/userResponse.js';
import User from '../models/user.js';
import { sendResponse } from '../util/utilities.js';
import { saveActionLog } from '../middlewares/common/actionLog.middleware.js';
import { CONSTANTS } from '../util/constants.js';

export const getQuestionnaire = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { type } = req.query; // 'ONBOARDING' or 'CHECKIN'

        if (!type || !['ONBOARDING', 'CHECKIN'].includes(type)) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid or missing questionnaire type. Use ONBOARDING or CHECKIN',
                data: {},
            });
        }

        // Fetch the active questionnaire with embedded steps and options
        const questionnaire = await Questionnaire.findOne({
            type: type,
            isActive: true
        }).lean();

        if (!questionnaire) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: `${type} questionnaire not found`,
                data: {},
            });
        }

        // Return the denormalized data directly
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
                steps: questionnaire.steps
            },
        });

    } catch (err) {
        next(err);
    }
}; 

export const getOnboardingQuestionnaire = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        // Fetch the active ONBOARDING questionnaire with embedded steps and options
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

        // Return the denormalized data directly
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
                steps: questionnaire.steps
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
        const { questionnaireId, answers, isOnboarding } = req.body;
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
            questionnaireId: questionnaireId,
            stepId: ans.stepId,
            selectedOptionId: ans.selectedOptionId ?? null,
            textValue: ans.textValue || null,
            numericValue: ans.numericValue ?? null
        }));

        if (responseDocs.length > 0) {
            await UserResponse.insertMany(responseDocs, { session });
        }

        // 3. Update hasOnboarded flag if this is an onboarding questionnaire
        if (isOnboarding) {
            await User.findByIdAndUpdate(
                userId,
                { hasOnboarded: true },
                { session }
            );
        }

        // 4. Log Action
        await saveActionLog({
            logType: CONSTANTS.LOG_TYPES.user.questionnaireSubmitted,
            userId: userId,
            details: { questionnaireId, isOnboarding: isOnboarding || false }
        });

        await session.commitTransaction();
        session.endSession();

        // 5. (Future) Trigger AI Generation here...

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
