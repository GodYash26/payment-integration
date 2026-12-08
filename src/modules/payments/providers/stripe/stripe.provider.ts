import stripe from 'stripe';
import { Injectable } from '@nestjs/common';
import {
    getStripeSecretKey,
    getStripeWebhookSecret,
} from './stripe.config.js';

@Injectable()
export class StripeProvider {
    private stripeClient: stripe;
    private webhookSecret: string;

    constructor() {
        const secretKey = getStripeSecretKey();
        this.stripeClient = new stripe(secretKey);
        this.webhookSecret = getStripeWebhookSecret();

    }

    //   create checkout session
    async createCheckoutSession(params: stripe.Checkout.SessionCreateParams, idempotencyKey: string): Promise<stripe.Checkout.Session> {
        return this.stripeClient.checkout.sessions.create(params, { idempotencyKey });
    }

    // retrieve checkout session
    async retrieveCheckoutSession(sessionId: string): Promise<stripe.Checkout.Session> {
        return this.stripeClient.checkout.sessions.retrieve(sessionId);
    }

    constructWebhookEvent(
        payload: Buffer,
        signature: string,
    ): stripe.Event {
        return this.stripeClient.webhooks.constructEvent(
            payload,
            signature,
            this.webhookSecret,
        );
    }

}