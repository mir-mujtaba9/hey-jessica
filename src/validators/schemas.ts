import Joi from 'joi';
import { JoiObjectId } from '../util/utilities.js';
import { CONSTANTS } from '../util/constants.js';

const PASSWORD_REGEX = new RegExp(
    '^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!.@#$%^&*]){12}'
);

const schemas: { [key: string]: Joi.ObjectSchema } = {
    '/user/signup': Joi.object().keys({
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
        email: Joi.string().trim().lowercase().email().required(),
        token: Joi.string().required(),
        newPassword: Joi.string().min(12).pattern(PASSWORD_REGEX).required(),
        confirmPassword: Joi.string().valid(Joi.ref('newPassword')).required().messages({
            'any.only': 'Confirm password does not match new password'
        }),
    }),
    '/user/create-profile': Joi.object().keys({
        firstName: Joi.string().trim().required(),
        lastName: Joi.string().trim().required(),
    }),
    // Upload profile picture is multipart/form-data, validation handled usually elsewhere or body is empty if only file
};

export default schemas;
