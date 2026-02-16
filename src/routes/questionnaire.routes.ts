import express from 'express';
import {
    getQuestionnaire,
    getOnboardingQuestionnaire,
    submitQuestionnaire
} from '../controllers/questionnaire.controller.js';
import { auth } from '../middlewares/common/auth.middleware.js';
import { validateOnboardingQuestionnaire } from '../middlewares/user/questionnaire.middleware.js';
import schemaValidator from '../validators/schemaValidator.js';

const router = express.Router();

// Get Questionnaire by Type (Generic - supports ONBOARDING or CHECKIN)
router.get(
    '/',
    auth,
    getQuestionnaire
);

// Get the Onboarding Questionnaire Flow (Specific - kept for backward compatibility)
router.get(
    '/onboarding',
    auth,
    getOnboardingQuestionnaire
);

// Submit Answers
router.post(
    '/submit',
    auth,
    schemaValidator('/questionnaire/submit'),
    validateOnboardingQuestionnaire,
    submitQuestionnaire
);

export default router;
