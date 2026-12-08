import stripe from 'stripe';
import { Injectable } from '@nestjs/common';
import { getStripeSecretKey } from './stripe.config.js';

@Injectable()
export class StripeProvider {
    private stripeClient: stripe;

    constructor() {
        const secretKey = getStripeSecretKey();
        this.stripeClient = new stripe(secretKey)

    }

    //   create checkout session
    async createCheckoutSession(params: stripe.Checkout.SessionCreateParams, idempotencyKey: string): Promise<stripe.Checkout.Session> {
        return this.stripeClient.checkout.sessions.create(params, { idempotencyKey });
    }

    // retrieve checkout session
    async retrieveCheckoutSession(sessionId: string): Promise<stripe.Checkout.Session> {
        return this.stripeClient.checkout.sessions.retrieve(sessionId);
    }

}