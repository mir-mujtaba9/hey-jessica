import { Request } from 'express';
import { ISubscription } from '../../models/subscription';

declare global {
    namespace Express {
        interface Request {
            user?: any; // Define a more specific User type later
            subscription?: ISubscription; // Subscription data
            hasPremium?: boolean; // Quick premium check
        }
    }
}
