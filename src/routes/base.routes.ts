import express from 'express';
import userAuthRoutes from './user/auth.routes.js';
import financialRoutes from './user/financial.routes.js';
import profileRoutes from './user/profile.routes.js';
import commonRoutes from './common/common.routes.js';
import subscriptionRoutes from './subscription.routes.js';

import questionnaireRoutes from './questionnaire.routes.js';

const router = express.Router();

// API V1 Routes
router.use('/v1/user', userAuthRoutes);
router.use('/v1/user', profileRoutes);
router.use('/v1/financial', financialRoutes);
router.use('/v1/common', commonRoutes);
router.use('/v1/questionnaire', questionnaireRoutes);
router.use('/v1/subscriptions', subscriptionRoutes);

export default router;
