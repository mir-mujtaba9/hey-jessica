import { Schema, model } from 'mongoose';

export interface IConfiguration {
    key: string;
    value: string;
    description?: string;
    updatedAt: Date;
}

const configurationSchema = new Schema<IConfiguration>(
    {
        key: {
            type: String,
            required: true,
            unique: true,
        },
        value: {
            type: String,
            required: true,
        },
        description: {
            type: String,
        },
        updatedAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
    }
);

const Configuration = model<IConfiguration>('Configuration', configurationSchema);

export default Configuration;
