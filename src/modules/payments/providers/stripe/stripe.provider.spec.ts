import stripe from "stripe";
import { StripeProvider } from "./stripe.provider.js";

describe("StripeProvider webhook signature verification", () => {
    beforeEach(() => {
        vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_webhook_unit_test");
        vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_webhook_unit_test");
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("constructs an event from its signed raw payload", () => {
        const payload = JSON.stringify({
            id: "evt_unit_test",
            object: "event",
            api_version: "2026-03-25.dahlia",
            created: 1_800_000_000,
            data: { object: { id: "cs_unit_test" } },
            livemode: false,
            pending_webhooks: 1,
            request: { id: null, idempotency_key: null },
            type: "checkout.session.completed",
        });
        const signature = stripe.webhooks.generateTestHeaderString({
            payload,
            secret: "whsec_webhook_unit_test",
        });
        const provider = new StripeProvider();

        expect(
            provider.constructWebhookEvent(Buffer.from(payload), signature),
        ).toMatchObject({
            id: "evt_unit_test",
            type: "checkout.session.completed",
        });
    });

    it("rejects a payload with an invalid signature", () => {
        const provider = new StripeProvider();

        expect(() =>
            provider.constructWebhookEvent(
                Buffer.from('{"id":"evt_tampered"}'),
                "t=1,v1=invalid",
            ),
        ).toThrow();
    });
});
