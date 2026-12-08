import {
    BadRequestException,
    Controller,
    Headers,
    Param,
    Post,
} from "@nestjs/common";

import { PaymentsService } from "./payments.service.js";

@Controller("api/v1/payments/stripe")
export class PaymentsController {
    constructor(
        private readonly paymentsService: PaymentsService,
    ) { }

    @Post("orders/:orderId/checkout-session")
    createSession(
        @Param("orderId") orderId: string,

        @Headers("idempotency-key")
        idempotencyKey?: string,
    ): Promise<unknown> {
        if (
            !idempotencyKey ||
            idempotencyKey.length < 16 ||
            idempotencyKey.length > 255 ||
            idempotencyKey !== idempotencyKey.trim()
        ) {
            throw new BadRequestException(
                "A valid Idempotency-Key header is required",
            );
        }

        return this.paymentsService.createStripeCheckoutSession(
            orderId,
            idempotencyKey,
        );
    }
}