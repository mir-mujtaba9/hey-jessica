import { Request, Response } from 'express';
import Configuration from '../../models/configuration.js';
import { sendResponse } from '../../util/utilities.js';
import { saveErrorLog } from '../../middlewares/common/errorLog.middleware.js';

// ==================== CONTACT US ====================

export const getContactUs = async (req: Request, res: Response) => {
    try {
        // Fetch contact information from configuration
        const configs = await Configuration.find({
            key: {
                $in: [
                    'contact_us_title',
                    'contact_us_description',
                    'contact_us_email',
                    'contact_us_phone',
                    'contact_us_website',
                ],
            },
        });

        // Create a map for easy access
        const configMap: { [key: string]: string } = {};
        configs.forEach((config) => {
            configMap[config.key] = config.value;
        });

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Contact information retrieved successfully',
            data: {
                title: configMap['contact_us_title'] || 'Contact Us',
                description:
                    configMap['contact_us_description'] ||
                    'Lorem ipsum dolor sit amet, consectetur adipis elit ulla pretium porttitor.',
                email: configMap['contact_us_email'] || 'abc@gmail.com',
                phone: configMap['contact_us_phone'] || '+13123232323',
                website: configMap['contact_us_website'] || 'www.herfinancialjourney.com',
            },
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};

// ==================== PRIVACY POLICY ====================

export const getPrivacyPolicy = async (req: Request, res: Response) => {
    try {
        // Fetch privacy policy from configuration
        const config = await Configuration.findOne({ key: 'privacy_policy' });

        const privacyPolicy =
            config?.value ||
            `Privacy Policy

Last Updated: [Date]

1. Introduction
Welcome to Her Financial Journey ("we," "our," or "us"). We are committed to protecting your personal information and your right to privacy.

2. Information We Collect
We collect personal information that you provide to us such as name, email address, and financial data you choose to share with our app.

3. How We Use Your Information
We use the information we collect to:
- Provide and maintain our service
- Notify you about changes to our service
- Provide customer support
- Monitor the usage of our service
- Detect, prevent and address technical issues

4. Data Security
We implement appropriate security measures to protect your personal information. However, no method of transmission over the Internet is 100% secure.

5. Your Rights
You have the right to:
- Access your personal data
- Correct inaccurate data
- Request deletion of your data
- Object to processing of your data
- Request restriction of processing

6. Contact Us
If you have questions about this Privacy Policy, please contact us at abc@gmail.com.`;

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Privacy policy retrieved successfully',
            data: {
                content: privacyPolicy,
            },
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};

// ==================== TERMS OF SERVICE ====================

export const getTermsOfService = async (req: Request, res: Response) => {
    try {
        // Fetch terms of service from configuration
        const config = await Configuration.findOne({ key: 'terms_of_service' });

        const termsOfService =
            config?.value ||
            `Terms of Service

Last Updated: [Date]

1. Acceptance of Terms
By accessing and using Her Financial Journey ("the App"), you accept and agree to be bound by the terms and provision of this agreement.

2. Use License
Permission is granted to temporarily use the App for personal, non-commercial purposes. This is the grant of a license, not a transfer of title.

3. User Account
You are responsible for:
- Maintaining the confidentiality of your account
- All activities that occur under your account
- Notifying us immediately of any unauthorized use

4. Prohibited Uses
You may not use the App:
- In any way that violates any applicable law or regulation
- To transmit any harmful or malicious code
- To collect or track personal information of others
- To impersonate or attempt to impersonate the company or another user

5. Intellectual Property
The App and its original content, features, and functionality are owned by Her Financial Journey and are protected by international copyright, trademark, and other intellectual property laws.

6. Termination
We may terminate or suspend your account immediately, without prior notice, for any reason including breach of these Terms.

7. Limitation of Liability
In no event shall Her Financial Journey be liable for any indirect, incidental, special, consequential or punitive damages arising out of your use of the App.

8. Governing Law
These Terms shall be governed by the laws of the United States, without regard to its conflict of law provisions.

9. Changes to Terms
We reserve the right to modify these terms at any time. We will notify users of any changes by updating the "Last Updated" date.

10. Contact Information
Questions about the Terms of Service should be sent to us at abc@gmail.com.`;

        return sendResponse(res, {
            statusCode: 200,
            success: true,
            message: 'Terms of service retrieved successfully',
            data: {
                content: termsOfService,
            },
        });
    } catch (err: any) {
        saveErrorLog({
            endpoint: req.originalUrl,
            params: Object.assign({
                urlParams: req.params,
                queryParams: req.query,
                bodyParams: req.body,
            }),
            errDetails: err,
            userId: null,
            adminId: null,
        });

        return sendResponse(res, {
            statusCode: 500,
            success: false,
            message: 'Error occurred. Please try again later.',
            data: {},
        });
    }
};
