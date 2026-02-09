import express from 'express';
import userAuthRoutes from './user/auth.routes.js';

const router = express.Router();

// API V1 Routes
router.use('/v1/user', userAuthRoutes);

export default router;
