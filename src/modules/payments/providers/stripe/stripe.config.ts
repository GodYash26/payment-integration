export function getStripeSecretKey(): string {
    const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeSecretKey) {
        throw new Error("STRIPE_SECRET_KEY is not set");
    }
    if (!stripeSecretKey.startsWith("sk_test_")) {
        throw new Error(
            "Payment Lab only supports Stripe test secret keys",
        );
    }

    return stripeSecretKey;
}

export function getStripeWebhookSecret(): string {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
        throw new Error("STRIPE_WEBHOOK_SECRET is not set");
    }
    if (!webhookSecret.startsWith("whsec_")) {
        throw new Error("STRIPE_WEBHOOK_SECRET is invalid");
    }

    return webhookSecret;
}