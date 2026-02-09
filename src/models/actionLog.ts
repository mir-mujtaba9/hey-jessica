import { Schema, model, ObjectId } from 'mongoose';
import { CONSTANTS } from '../util/constants.js';

interface IActionLog {
    _id: ObjectId;
    logType: string;
    details: object;
    userId: ObjectId;
    adminId: ObjectId;
    loginAs: string;
}

const actionLogsSchema = new Schema<IActionLog>(
    {
        _id: { type: Schema.Types.ObjectId, auto: true },
        logType: {
            type: String,
            enum: Object.values(CONSTANTS.LOG_TYPES.user).concat(
                Object.values(CONSTANTS.LOG_TYPES.admin)
            ),
            required: true,
        },
        details: { type: Object },
        userId: {
            type: Schema.Types.ObjectId,
            ref: 'users',
            default: null,
        },
        adminId: {
            type: Schema.Types.ObjectId,
            ref: 'admins',
            default: null,
        },
        loginAs: {
            type: String,
            default: null,
        },
    },
    { timestamps: true }
);

const ActionLog = model<IActionLog>('actionLogs', actionLogsSchema);

export default ActionLog;
