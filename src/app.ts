import express, { Express, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import router from './routes/base.routes.js';
import { sendResponse } from './util/utilities.js';
import { saveErrorLog } from './middlewares/common/errorLog.middleware.js';

dotenv.config();

const app: Express = express();

// Middlewares
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(morgan('dev'));

// Trust proxy - required for Heroku and other reverse proxies
app.set('trust proxy', 1);

// Rate Limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // Limit each IP to 100 requests per `window` (here, per 15 minutes)
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
});

app.use('/api', limiter);

// Database Connection
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI!);
        console.log('MongoDB Connected');
    } catch (err) {
        console.error('MongoDB Connection Error:', err);
        process.exit(1);
    }
};

await connectDB();

// Routing
app.use('/api', router);

// Health check
app.get('/', (req: Request, res: Response) => {
    return sendResponse(res, {
        statusCode: 200,
        success: true,
        message: 'OK',
        data: { success: true },
    });
});

// Error Handling
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    if (err) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: (req as any).user ? (req as any).user._id : null,
            adminId: null,
            ipAddress: req.ip
        });

        console.error(err); // Log to console for dev

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Internal Server Error',
            data: {},
        });
    }
    next();
});

// 404 Handler
app.use((req: Request, res: Response) => {
    return sendResponse(res, {
        statusCode: 404,
        success: false,
        message: 'Route not found',
        data: {},
    });
});

// Server Start
const port = process.env.PORT || 8000;
app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});

export default app;
