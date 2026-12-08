import {
    BadRequestException,
    Controller,
    Headers,
    Post,
    Req,
} from "@nestjs/common";
import type { RawBodyRequest } from "@nestjs/common";
import type { Request } from "express";
import { StripeProvider } from "../providers/stripe/stripe.provider.js";
import { StripeWebhookService } from "./stripe-webhook.service.js";

@Controller("api/v1/webhooks/stripe")
export class WebhooksController {
    constructor(
        private readonly stripeProvider: StripeProvider,
        private readonly stripeWebhookService: StripeWebhookService,
    ) { }

    @Post()
    async receiveStripeEvent(
        @Req() request: RawBodyRequest<Request>,
        @Headers("stripe-signature") signature?: string,
    ) {
        if (!request.rawBody || !signature) {
            throw new BadRequestException(
                "Stripe webhook body and signature are required",
            );
        }

        let event;
        try {
            event = this.stripeProvider.constructWebhookEvent(
                request.rawBody,
                signature,
            );
        } catch {
            throw new BadRequestException("Invalid Stripe webhook signature");
        }

        return this.stripeWebhookService.processEvent(event);
    }
}