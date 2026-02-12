
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Questionnaire from '../models/questionnaire.js';
import { generateRandomToken } from '../util/utilities.js';

dotenv.config();

const seedQuestionnaire = async () => {
    try {
        await mongoose.connect("mongodb+srv://usmanlegharidev:usmanlegharidev@cluster0.7apqv.mongodb.net/her-financial-journey");
        console.log('MongoDB Connected for Seeding');

        // Clear existing CHECKIN questionnaire if exists
        const existingQ = await Questionnaire.findOne({ type: 'CHECKIN' });
        if (existingQ) {
            console.log('Clearing existing CHECKIN questionnaire...');
            await Questionnaire.deleteOne({ _id: existingQ._id });
        }

        // Create the 7-screen questionnaire with embedded steps and options
        const questionnaire = await new Questionnaire({
            title: 'Financial Check-In',
            type: 'CHECKIN',
            isActive: true,
            steps: [
                // Screen 1: Housing Status
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 0,
                    type: 'QUESTION',
                    heading: 'Housing Status',
                    promptText: 'What is your current housing situation?',
                    options: [
                        { _id: generateRandomToken('0A', 6), optionIndex: 0, text: 'Renting', value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 1, text: 'Own a home', value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 2, text: 'Living with family', value: 0 },
                    ]
                },
                // Screen 2: Employment Status
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 1,
                    type: 'QUESTION',
                    heading: 'Employment Status',
                    promptText: 'Which statement best describes your current employment status?',
                    options: [
                        { _id: generateRandomToken('0A', 6), optionIndex: 0, text: 'Employed full-time', value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 1, text: 'Self-employed or freelance', value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 2, text: 'Student', value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 3, text: 'Unemployed or recently retired', value: 0 },
                    ]
                },
                // Screen 3: Retirement Contribution
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 2,
                    type: 'QUESTION',
                    heading: 'Retirement Contribution',
                    promptText: 'I contribute to my retirement account…',
                    options: [
                        { _id: generateRandomToken('0A', 6), optionIndex: 0, text: 'Monthly', value: 10 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 1, text: "I don't have one", value: 0 },
                    ]
                },
                // Screen 4: Stocks Knowledge
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 3,
                    type: 'QUESTION',
                    heading: 'Stocks Knowledge',
                    promptText: 'My knowledge of stocks is…',
                    options: [
                        { _id: generateRandomToken('0A', 6), optionIndex: 0, text: 'As broth in soup', value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 1, text: "I don't know", value: 0 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 2, text: 'Actively invest in them', value: 10 },
                        { _id: generateRandomToken('0A', 6), optionIndex: 3, text: "I've heard people talk about them", value: 5 },
                    ]
                },
                // Screen 5: Rent (Data Input)
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 4,
                    type: 'DATA_INPUT',
                    heading: 'Rent',
                    promptText: 'Rent',
                    relatedFinancialField: 'liabilities.current.rent',
                },
                // Screen 6: Insurance Premiums (Data Input)
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 5,
                    type: 'DATA_INPUT',
                    heading: 'Insurance Premiums',
                    promptText: 'Insurance premiums',
                    relatedFinancialField: 'liabilities.current.insurancePremiums',
                },
                // Screen 7: Taxes (Data Input)
                {
                    _id: generateRandomToken('0A', 6),
                    stepIndex: 6,
                    type: 'DATA_INPUT',
                    heading: 'Taxes',
                    promptText: 'Taxes',
                    relatedFinancialField: 'liabilities.current.taxes',
                }
            ]
        }).save();

        console.log(`✅ Created Questionnaire: ${questionnaire.title}`);
        console.log(`   Type: ${questionnaire.type}`);
        console.log(`   Steps: ${questionnaire.steps.length}`);
        console.log('\nSeeding Complete! Press Ctrl+C to exit.');
        process.exit(0);

    } catch (err) {
        console.error('❌ Seeding Error:', err);
        process.exit(1);
    }
};

seedQuestionnaire();


