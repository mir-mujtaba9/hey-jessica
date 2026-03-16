import Joi from 'joi';
import { JoiObjectId } from '../util/utilities.js';
import { CONSTANTS } from '../util/constants.js';

const PASSWORD_REGEX = new RegExp(
    '^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!.@#$%^&*]){12}'
);

const schemas: { [key: string]: Joi.ObjectSchema } = {
    '/user/signup': Joi.object().keys({
        name: Joi.string().trim().min(1).max(100).required(),
        email: Joi.string().trim().lowercase().email().required(),
        password: Joi.string().min(12).pattern(PASSWORD_REGEX).required(),
        confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
            'any.only': 'Confirm password does not match password'
        }),
        signupMethod: Joi.string().valid('email', 'google', 'apple').default('email'),
        socialId: Joi.string().when('signupMethod', {
            is: 'email',
            then: Joi.forbidden(),
            otherwise: Joi.required()
        })
    }),
    '/user/login': Joi.object().keys({
        email: Joi.string().trim().lowercase().email().required(),
        password: Joi.string().required(),
    }),
    '/user/verify-email': Joi.object().keys({
        email: Joi.string().trim().lowercase().email().required(),
        token: Joi.string().required(),
    }),
    '/user/forgot-password': Joi.object().keys({
        email: Joi.string().trim().lowercase().email().required(),
    }),
    '/user/reset-password': Joi.object().keys({
        newPassword: Joi.string().min(12).pattern(PASSWORD_REGEX).required(),
        confirmPassword: Joi.string().valid(Joi.ref('newPassword')).required().messages({
            'any.only': 'Confirm password does not match new password'
        }),
    }),
    '/user/verify-password-reset-token': Joi.object().keys({
        email: Joi.string().trim().lowercase().email().required(),
        token: Joi.string().required(),
    }),
    '/user/create-profile': Joi.object().keys({
        name: Joi.string().trim().required(),
    }),
    // Upload profile picture is multipart/form-data, validation handled usually elsewhere or body is empty if only file
    '/questionnaire/submit': Joi.object().keys({
        questionnaireId: JoiObjectId().required(),
        answers: Joi.array().items(
            Joi.object().keys({
                stepId: Joi.string().required(),
                selectedOptionId: Joi.string().allow(null),
                textValue: Joi.string().allow(null, ''),
                numericValue: Joi.number().allow(null)
            })
        ).required().min(1),
        isOnboarding: Joi.boolean().optional()
    }),
    '/user/register-user': Joi.object().keys({
        name: Joi.string().trim().min(1).max(100).required(),
        email: Joi.string().trim().lowercase().email().required(),
    }),
    '/user/refresh-token': Joi.object().keys({
        refreshToken: Joi.string().required(),
    }),
    '/user/resend-otp': Joi.object().keys({
        email: Joi.string().trim().lowercase().email().required(),
    }),
    '/user/google-token-login': Joi.object().keys({
        idToken: Joi.string().required(),
    }),
    '/user/upload-profile-picture': Joi.object().keys({
        mimeType: Joi.string()
            .valid('image/jpeg', 'image/png', 'image/webp')
            .required(),
    }),
    '/user/confirm-profile-picture': Joi.object().keys({
        fileKey: Joi.string()
            .pattern(/^profile-images\/[A-Za-z0-9]+\/.+/)
            .required(),
    }),
    '/financial/assets/add-items': Joi.object().keys({
        subCategoryId: JoiObjectId().required(),
        items: Joi.array()
            .min(1)
            .max(10)
            .items(
                Joi.object().keys({
                    name: Joi.string().trim().required(),
                    value: Joi.number().min(0).required(),
                })
            )
            .required(),
    }),
    '/financial/assets/:itemId': Joi.object()
        .keys({
            name: Joi.string().trim().optional(),
            value: Joi.number().min(0).optional(),
        })
        .min(1),
    '/financial/liabilities/add-items': Joi.object().keys({
        subCategoryId: JoiObjectId().required(),
        items: Joi.array()
            .min(1)
            .max(10)
            .items(
                Joi.object().keys({
                    name: Joi.string().trim().required(),
                    value: Joi.number().min(0).required(),
                })
            )
            .required(),
    }),
    '/financial/liabilities/:itemId': Joi.object()
        .keys({
            name: Joi.string().trim().optional(),
            value: Joi.number().min(0).optional(),
        })
        .min(1),
    
    // ==================== BUDGETING APIS ====================
    '/financial/budgeting/add-items': Joi.object().keys({
        categoryId: JoiObjectId().required(),
        items: Joi.array()
            .items(
                Joi.object().keys({
                    name: Joi.string().trim().required(),
                    goal: Joi.number().min(0).default(0),
                    actual: Joi.number().min(0).default(0),
                })
            )
            .min(1)
            .required(),
    }),
    '/financial/budgeting/:itemId': Joi.object()
        .keys({
            name: Joi.string().trim().optional(),
            goal: Joi.number().min(0).optional(),
            actual: Joi.number().min(0).optional(),
        })
        .min(1),
    
    // ==================== USER PROFILE APIS ====================
    '/user/profile': Joi.object().keys({
        name: Joi.string().trim().min(1).max(100).required(),
    }),
    '/user/notification-settings': Joi.object()
        .keys({
            emailNotifications: Joi.boolean().optional(),
            pushNotifications: Joi.boolean().optional(),
            smsNotifications: Joi.boolean().optional(),
        })
        .min(1),
    '/user/feedback': Joi.object().keys({
        feedback: Joi.string().trim().min(10).max(2000).required(),
    }),
    '/user/account': Joi.object().keys({
        password: Joi.string().required(),
    }),

    // ==================== SUBSCRIPTION APIS ====================
    '/subscriptions/webhook': Joi.object().keys({
        api_version: Joi.string().required(),
        event: Joi.object().required()
    }),
};

export default schemas;
