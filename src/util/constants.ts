export const CONSTANTS = {
    ACCOUNT_SOCIAL_TYPES: {
        GOOGLE: 'google',
        FACEBOOK: 'facebook',
        APPLE: 'apple',
    },
    LOG_TYPES: {
        user: {
            signup: 'user-signed-up',
            signin: 'user-signed-in',
            refreshToken: 'user-refresh-token',
            socialSignin: 'user-social-signed-in',
            socialSignup: 'user-social-signed-up',
            userRegisteredPreSignup: 'user-registered-pre-signup',
            logout: 'user-logged-out',
            forgotPassword: 'user-forgot-password',
            resetPassword: 'user-reset-password',
            updatedPassword: 'user-updated-password',
            emailAddressVerified: 'user-email-address-verified',
            phoneNumberVerified: 'user-phone-number-verified',
            homeAddressUpdated: 'user-home-address-updated',
            profileUpdated: 'user-profile-updated',
            questionnaireSubmitted: 'questionnaire-submitted',
            userResendOtp: 'user-resend-otp',
            assetsAdded: 'user-assets-added',
            assetUpdated: 'user-asset-updated',
            assetDeleted: 'user-asset-deleted',
            liabilitiesAdded: 'user-liabilities-added',
            liabilityUpdated: 'user-liability-updated',
            liabilityDeleted: 'user-liability-deleted',
            notificationSettingsUpdated: 'user-notification-settings-updated',
            feedbackSubmitted: 'user-feedback-submitted',
            accountDeleted: 'user-account-deleted',
            budgetItemsAdded: 'user-budget-items-added',
            budgetItemUpdated: 'user-budget-item-updated',
            budgetItemDeleted: 'user-budget-item-deleted',
        },
        admin: {
            // Minimal admin logs for now
            adminAccountCreated: 'admin-account-created',
        },
    },
    EMAIL_TEMPLATES: {
        signup: `<html>
		<body>
			<h3>Dear <strong>@USER_NAME,</strong></h3>
			<p>Welcome to our App! We are thrilled to have you on board. Please click on the following link to verify your email ${process.env.EMAIL_VERIFICATION_REDIRECTION_LINK}?token=@RANDOM_TOKEN</p>
		
			<div class="footer">
				<p>Regards, <br>
				Support Team</p>
			</div>
		</body>
		</html>`,
        verifyEmail: `<html>
		<body>
			<h3>Dear <strong>@USER_NAME,</strong></h3>
			<p>Please use following link to verify your email address: ${process.env.EMAIL_VERIFICATION_REDIRECTION_LINK}?token=@RANDOM_TOKEN</p>
		
			<div class="footer">
				<p>Regards, <br>
				Support Team</p>
			</div>
		</body>
		</html>`,
    },
    INTERNAL_BLACKLISTED_EMAIL_DOMAINS: [
        'bankrau.com',
        'tempmail.com',
        'hikuhu.com',
    ],
};
