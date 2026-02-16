import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Questionnaire from '../../models/questionnaire.js';
import { sendResponse } from '../../util/utilities.js';

/**
 * Middleware to validate that when isOnboarding flag is passed,
 * the questionnaire is indeed of type ONBOARDING
 */
export const validateOnboardingQuestionnaire = async (
    req: any,
    res: Response,
    next: NextFunction
) => {
    try {
        const { questionnaireId, isOnboarding } = req.body;

        // Only validate if isOnboarding flag is explicitly set to true
        if (!isOnboarding) {
            return next();
        }

        // Validate questionnaireId format
        if (!mongoose.Types.ObjectId.isValid(questionnaireId)) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'Invalid questionnaire ID',
                data: {},
            });
        }

        // Fetch the questionnaire to validate its type
        const questionnaire = await Questionnaire.findById(questionnaireId).select('type').lean();

        if (!questionnaire) {
            return sendResponse(res, {
                statusCode: 404,
                success: false,
                message: 'Questionnaire not found',
                data: {},
            });
        }

        // Validate that the questionnaire type is ONBOARDING
        if (questionnaire.type !== 'ONBOARDING') {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: 'The specified questionnaire is not an onboarding questionnaire',
                data: {},
            });
        }

        // Validation passed, continue to next middleware/controller
        next();
    } catch (err) {
        next(err);
    }
};
