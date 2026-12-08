import { Test, TestingModule } from "@nestjs/testing";
import type stripe from "stripe";
import { PrismaService } from "../../../prisma/prisma.service.js";
import { StripeWebhookService } from "./stripe-webhook.service.js";

function createHarness() {
    const payment = {
        id: "payment-1",
        orderId: "order-1",
        amountMinor: 4999,
        currency: "USD",
        status: "PENDING",
        paidAt: null as Date | null,
    };
    const attempt = {
        id: "attempt-1",
        paymentId: "payment-1",
        provider: "STRIPE",
        attemptNumber: 1,
        amountMinor: 4999,
        currency: "USD",
        status: "INITIATED",
        providerCheckoutId: "cs_test_1",
        providerPaymentId: "pi_test_1",
        providerStatus: "unpaid",
        expiresAt: null as Date | null,
        completedAt: null as Date | null,
    };
    const order = {
        id: "order-1",
        status: "PENDING_PAYMENT",
    };
    const events = new Map<string, Record<string, unknown> & { id: string }>();
    const transactions = new Map<
        string,
        Record<string, unknown> & { id: string }
    >();
    let eventSequence = 0;
    let transactionSequence = 0;

    const paymentProviderEvent = {
        findUnique: vi.fn(
            async ({
                where,
            }: {
                where: { provider_dedupeKey: { dedupeKey: string } };
            }) => events.get(where.provider_dedupeKey.dedupeKey) ?? null,
        ),
        create: vi.fn(
            async ({ data }: { data: Record<string, unknown> }) => {
                const created = {
                    id: `event-${++eventSequence}`,
                    status: "RECEIVED",
                    ...data,
                };
                events.set(created.dedupeKey as string, created);
                return created;
            },
        ),
        update: vi.fn(
            async ({
                where,
                data,
            }: {
                where: { id: string };
                data: Record<string, unknown>;
            }) => {
                const found = [...events.values()].find(
                    (event) => event.id === where.id,
                );
                if (!found) throw new Error("Missing provider event");
                Object.assign(found, data);
                return found;
            },
        ),
    };
    const paymentAttempt = {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
            where.id === attempt.id ? attempt : null,
        ),
        findFirst: vi.fn(
            async ({
                where,
                orderBy,
            }: {
                where: {
                    paymentId?: string;
                    provider?: string;
                    providerCheckoutId?: string;
                };
                orderBy?: { attemptNumber: "desc" | "asc" };
            }) => {
                const matches =
                    attempt.paymentId === where.paymentId &&
                    (!where.provider || where.provider === attempt.provider) &&
                    (!where.providerCheckoutId ||
                        where.providerCheckoutId === attempt.providerCheckoutId);
                if (!matches) return null;
                if (orderBy?.attemptNumber === "desc") return attempt;
                return attempt;
            },
        ),
        update: vi.fn(
            async ({
                where,
                data,
            }: {
                where: { id: string };
                data: Record<string, unknown>;
            }) => {
                if (where.id !== attempt.id) throw new Error("Missing attempt");
                Object.assign(attempt, data);
                return attempt;
            },
        ),
    };
    const paymentDelegate = {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
            where.id === payment.id ? payment : null,
        ),
        update: vi.fn(
            async ({
                where,
                data,
            }: {
                where: { id: string };
                data: Record<string, unknown>;
            }) => {
                if (where.id !== payment.id) throw new Error("Missing payment");
                Object.assign(payment, data);
                return payment;
            },
        ),
    };
    const orderDelegate = {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
            where.id === order.id ? order : null,
        ),
        updateMany: vi.fn(
            async ({
                where,
                data,
            }: {
                where: { id: string; status: string };
                data: Record<string, unknown>;
            }) => {
                if (where.id !== order.id || where.status !== order.status) {
                    return { count: 0 };
                }
                Object.assign(order, data);
                return { count: 1 };
            },
        ),
    };
    const paymentTransaction = {
        upsert: vi.fn(
            async ({
                where,
                create,
                update,
            }: {
                where: {
                    provider_providerOperationId: {
                        providerOperationId: string;
                    };
                };
                create: Record<string, unknown>;
                update: Record<string, unknown>;
            }) => {
                const operationId =
                    where.provider_providerOperationId.providerOperationId;
                let transaction = transactions.get(operationId);
                if (!transaction) {
                    transaction = {
                        id: `transaction-${++transactionSequence}`,
                        ...create,
                    };
                    transactions.set(operationId, transaction);
                } else {
                    Object.assign(transaction, update);
                }
                return transaction;
            },
        ),
    };
    const tx = {
        paymentProviderEvent,
        paymentAttempt,
        payment: paymentDelegate,
        order: orderDelegate,
        paymentTransaction,
        $queryRaw: vi.fn(async () => []),
    };
    const prisma = {
        paymentProviderEvent,
        $transaction: vi.fn(
            async (operation: (transaction: typeof tx) => Promise<unknown>) =>
                operation(tx),
        ),
    };
    let module: TestingModule;
    let service: StripeWebhookService;

    return {
        payment,
        attempt,
        order,
        events,
        transactions,
        paymentProviderEvent,
        paymentAttempt,
        paymentDelegate,
        orderDelegate,
        paymentTransaction,
        async init() {
            module = await Test.createTestingModule({
                providers: [
                    StripeWebhookService,
                    { provide: PrismaService, useValue: prisma },
                ],
            }).compile();
            service = module.get(StripeWebhookService);
            return service;
        },
        async close() {
            await module.close();
        },
        service() {
            return service;
        },
    };
}

function createEvent(
    type: string,
    id: string,
    paymentStatus: "paid" | "unpaid" = "unpaid",
): stripe.Event {
    return {
        id,
        object: "event",
        api_version: "2026-03-25.dahlia",
        created: 1_800_000_000,
        data: {
            object: {
                id: "cs_test_1",
                object: "checkout.session",
                amount_total: 4999,
                currency: "usd",
                payment_status: paymentStatus,
                payment_intent: "pi_test_1",
                client_reference_id: "order-1",
                metadata: {
                    orderId: "order-1",
                    paymentId: "payment-1",
                    paymentAttemptId: "attempt-1",
                },
                expires_at: 1_800_000_100,
            },
        },
        livemode: false,
        pending_webhooks: 1,
        request: { id: null, idempotency_key: null },
        type,
    } as stripe.Event;
}

describe("StripeWebhookService", () => {
    let harness: ReturnType<typeof createHarness>;
    let service: StripeWebhookService;

    beforeEach(async () => {
        harness = createHarness();
        service = await harness.init();
    });

    afterEach(async () => {
        await harness.close();
    });

    it("atomically marks a paid completed session successful", async () => {
        const result = await service.processEvent(
            createEvent("checkout.session.completed", "evt_paid", "paid"),
        );

        expect(result.status).toBe("PROCESSED");
        expect(harness.payment.status).toBe("SUCCEEDED");
        expect(harness.payment.paidAt).toBeInstanceOf(Date);
        expect(harness.attempt.status).toBe("SUCCEEDED");
        expect(harness.order.status).toBe("PAID");
        expect(harness.transactions.size).toBe(1);
        expect([...harness.transactions.values()][0].status).toBe("SUCCEEDED");
        expect([...harness.events.values()][0].status).toBe("PROCESSED");
        expect(harness.paymentTransaction.upsert).toHaveBeenCalledTimes(1);
        expect(harness.orderDelegate.updateMany).toHaveBeenCalledTimes(1);
    });

    it("keeps a completed but unpaid session in processing", async () => {
        const result = await service.processEvent(
            createEvent("checkout.session.completed", "evt_processing"),
        );

        expect(result.status).toBe("PROCESSED");
        expect(harness.payment.status).toBe("PROCESSING");
        expect(harness.attempt.status).toBe("PROCESSING");
        expect(harness.order.status).toBe("PENDING_PAYMENT");
        expect([...harness.transactions.values()][0].status).toBe("PENDING");
    });

    it("marks an asynchronously succeeded, paid session successful", async () => {
        await service.processEvent(
            createEvent(
                "checkout.session.async_payment_succeeded",
                "evt_async_paid",
                "paid",
            ),
        );

        expect(harness.payment.status).toBe("SUCCEEDED");
        expect(harness.attempt.status).toBe("SUCCEEDED");
        expect(harness.order.status).toBe("PAID");
    });

    it("marks an asynchronously failed session failed without marking the order paid", async () => {
        await service.processEvent(
            createEvent(
                "checkout.session.async_payment_failed",
                "evt_async_failed",
            ),
        );

        expect(harness.payment.status).toBe("FAILED");
        expect(harness.attempt.status).toBe("FAILED");
        expect(harness.order.status).toBe("PENDING_PAYMENT");
        expect([...harness.transactions.values()][0].status).toBe("FAILED");
    });

    it("expires an unpaid session", async () => {
        await service.processEvent(
            createEvent("checkout.session.expired", "evt_expired"),
        );

        expect(harness.payment.status).toBe("EXPIRED");
        expect(harness.attempt.status).toBe("EXPIRED");
        expect(harness.order.status).toBe("PENDING_PAYMENT");
    });

    it("deduplicates Stripe event delivery", async () => {
        const event = createEvent(
            "checkout.session.completed",
            "evt_duplicate",
            "paid",
        );
        const first = await service.processEvent(event);
        const duplicate = await service.processEvent(event);

        expect(first.duplicate).toBe(false);
        expect(duplicate).toMatchObject({
            duplicate: true,
            status: "PROCESSED",
        });
        expect(harness.events.size).toBe(1);
        expect(harness.paymentTransaction.upsert).toHaveBeenCalledTimes(1);
    });

    it("ignores a late failure after a successful payment", async () => {
        await service.processEvent(
            createEvent("checkout.session.completed", "evt_success", "paid"),
        );

        const result = await service.processEvent(
            createEvent(
                "checkout.session.async_payment_failed",
                "evt_late_failure",
            ),
        );

        expect(result.status).toBe("IGNORED");
        expect(harness.payment.status).toBe("SUCCEEDED");
        expect(harness.attempt.status).toBe("SUCCEEDED");
        expect(harness.order.status).toBe("PAID");
        expect(harness.transactions.size).toBe(1);
    });
});
