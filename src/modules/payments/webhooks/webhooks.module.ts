import { Module } from "@nestjs/common";
import { PrismaModule } from "../../../prisma/prisma.module.js";
import { StripeModule } from "../providers/stripe/stripe.module.js";
import { WebhooksController } from "./webhooks.controller.js";
import { StripeWebhookService } from "./stripe-webhook.service.js";

@Module({
    imports: [PrismaModule, StripeModule],
    controllers: [WebhooksController],
    providers: [StripeWebhookService],
})
export class WebhooksModule { }