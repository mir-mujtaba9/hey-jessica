import { Request, Response, NextFunction } from 'express';
import schemas from './schemas.js';
import { sendResponse } from '../util/utilities.js';

const supportedMethods = ['post', 'put', 'patch', 'delete'];

const validationOptions = {
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true, // changed to true to remove unknown fields instead of erroring, or stick to false per reference? 
    // reference had allowUnknown: false, stripUnknown: false. I'll stick to reference "every minor detail".
};

const schemaValidator = (path: string) => {
    const schema = schemas[path];

    if (!schema) {
        throw new Error(`Schema not found for path: ${path}`);
    }

    return (req: Request, res: Response, next: NextFunction) => {
        const method = req.method.toLowerCase();

        if (!supportedMethods.includes(method)) {
            return next();
        }

        const { error, value } = schema.validate(req.body, {
            abortEarly: false,
            allowUnknown: false,
            stripUnknown: false
        });

        if (error) {
            return sendResponse(res, {
                statusCode: 400,
                success: false,
                message: error?.details[0].message,
                data: {},
            });
        }

        // validation successful
        req.body = value;
        next();
    };
};

export default schemaValidator;
