import { Router } from 'express';
import {
    getContactUs,
    getPrivacyPolicy,
    getTermsOfService,
} from '../../controllers/common/common.controller.js';

const router = Router();

// Public routes - no authentication required
router.get('/contact-us', getContactUs);
router.get('/privacy-policy', getPrivacyPolicy);
router.get('/terms-of-service', getTermsOfService);

export default router;
