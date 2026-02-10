import express from 'express';
import {
    getOnboardingQuestionnaire,
    submitQuestionnaire
} from '../controllers/questionnaire.controller.js';
import { auth } from '../middlewares/common/auth.middleware.js';
import schemaValidator from '../validators/schemaValidator.js';

const router = express.Router();

// Get the Onboarding Questionnaire Flow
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
    submitQuestionnaire
);

export default router;
