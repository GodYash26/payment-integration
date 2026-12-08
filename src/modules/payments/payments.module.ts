import { Module } from "@nestjs/common";

import { StripeModule } from "./providers/stripe/stripe.module.js";

import { PaymentsController } from "./payments.controller.js";
import { PaymentsService } from "./payments.service.js";

@Module({
    imports: [StripeModule],

    controllers: [PaymentsController],

    providers: [PaymentsService],
})
export class PaymentsModule { }