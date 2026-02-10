import express from 'express';
import userAuthRoutes from './user/auth.routes.js';

import questionnaireRoutes from './questionnaire.routes.js';

const router = express.Router();

// API V1 Routes
router.use('/v1/user', userAuthRoutes);
router.use('/v1/questionnaire', questionnaireRoutes);

export default router;
