import { BadRequestException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import type { RawBodyRequest } from "@nestjs/common";
import type { Request } from "express";
import type stripe from "stripe";
import { StripeProvider } from "../providers/stripe/stripe.provider.js";
import { StripeWebhookService } from "./stripe-webhook.service.js";
import { WebhooksController } from "./webhooks.controller.js";

describe("WebhooksController", () => {
    let controller: WebhooksController;
    const event = {
        id: "evt_controller_test",
        type: "checkout.session.completed",
    } as stripe.Event;
    const constructWebhookEvent = vi.fn();
    const processEvent = vi.fn();
    let module: TestingModule;

    beforeEach(async () => {
        constructWebhookEvent.mockReset().mockReturnValue(event);
        processEvent.mockReset().mockResolvedValue({
            received: true,
            duplicate: false,
            eventId: event.id,
            status: "PROCESSED",
        });
        module = await Test.createTestingModule({
            controllers: [WebhooksController],
            providers: [
                {
                    provide: StripeProvider,
                    useValue: { constructWebhookEvent },
                },
                {
                    provide: StripeWebhookService,
                    useValue: { processEvent },
                },
            ],
        }).compile();
        controller = module.get(WebhooksController);
    });

    afterEach(async () => {
        await module.close();
    });

    it("requires the captured raw request body and Stripe signature", async () => {
        await expect(
            controller.receiveStripeEvent(
                {} as RawBodyRequest<Request>,
                undefined,
            ),
        ).rejects.toBeInstanceOf(BadRequestException);

        expect(constructWebhookEvent).not.toHaveBeenCalled();
    });

    it("verifies and processes the exact raw payload", async () => {
        const rawBody = Buffer.from('{"id":"evt_controller_test"}');

        await expect(
            controller.receiveStripeEvent(
                { rawBody } as RawBodyRequest<Request>,
                "t=signature",
            ),
        ).resolves.toMatchObject({
            eventId: event.id,
            status: "PROCESSED",
        });

        expect(constructWebhookEvent).toHaveBeenCalledWith(
            rawBody,
            "t=signature",
        );
        expect(processEvent).toHaveBeenCalledWith(event);
    });

    it("rejects invalid signatures without processing the event", async () => {
        constructWebhookEvent.mockImplementation(() => {
            throw new Error("signature mismatch");
        });

        await expect(
            controller.receiveStripeEvent(
                { rawBody: Buffer.from("{}") } as RawBodyRequest<Request>,
                "invalid",
            ),
        ).rejects.toBeInstanceOf(BadRequestException);

        expect(processEvent).not.toHaveBeenCalled();
    });
});
