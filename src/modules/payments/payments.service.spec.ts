import { ConflictException, BadGatewayException } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { PrismaService } from "../../prisma/prisma.service.js";
import { StripeProvider } from "./providers/stripe/stripe.provider.js";
import { PaymentsService } from "./payments.service.js";

type TestOrder = {
    id: string;
    status: string;
    totalMinor: number;
    currency: string;
    customerEmail: string | null;
    items: Array<{
        id: string;
        productName: string;
        unitPriceMinor: number;
        quantity: number;
        lineTotalMinor: number;
    }>;
};

function createHarness() {
    const orders = new Map<string, TestOrder>([
        [
            "order-1",
            {
                id: "order-1",
                status: "PENDING_PAYMENT",
                totalMinor: 4999,
                currency: "USD",
                customerEmail: "one@example.com",
                items: [
                    {
                        id: "item-1",
                        productName: "Travel Backpack",
                        unitPriceMinor: 4999,
                        quantity: 1,
                        lineTotalMinor: 4999,
                    },
                ],
            },
        ],
        [
            "order-2",
            {
                id: "order-2",
                status: "PENDING_PAYMENT",
                totalMinor: 2499,
                currency: "USD",
                customerEmail: "two@example.com",
                items: [
                    {
                        id: "item-2",
                        productName: "Travel Adapter",
                        unitPriceMinor: 2499,
                        quantity: 1,
                        lineTotalMinor: 2499,
                    },
                ],
            },
        ],
    ]);
    const originalOrders = structuredClone([...orders.values()]);
    const payments = new Map<
        string,
        {
            id: string;
            orderId: string;
            amountMinor: number;
            currency: string;
            status: string;
        }
    >();
    const paymentByOrder = new Map<string, string>();
    const attempts = new Map<
        string,
        Record<string, unknown> & {
            id: string;
            paymentId: string;
            provider: string;
            attemptNumber: number;
            idempotencyKey: string;
            requestFingerprint: string;
            status: string;
            providerCheckoutId: string | null;
        }
    >();
    let attemptSequence = 0;
    let paymentSequence = 0;
    let transactionQueue = Promise.resolve();

    const paymentFindUnique = vi.fn(async ({ where }: { where: { id: string } }) =>
        payments.get(where.id) ?? null,
    );
    const paymentUpsert = vi.fn(
        async ({
            where,
            create,
        }: {
            where: { orderId_purpose_sequence: { orderId: string } };
            create: {
                orderId: string;
                amountMinor: number;
                currency: string;
                status: string;
            };
        }) => {
            const existingId = paymentByOrder.get(
                where.orderId_purpose_sequence.orderId,
            );
            if (existingId) return payments.get(existingId)!;

            const payment = {
                id: `payment-${++paymentSequence}`,
                ...create,
            };
            payments.set(payment.id, payment);
            paymentByOrder.set(payment.orderId, payment.id);
            return payment;
        },
    );
    const paymentUpdate = vi.fn(
        async ({
            where,
            data,
        }: {
            where: { id: string };
            data: Record<string, unknown>;
        }) => {
            const payment = payments.get(where.id);
            if (!payment) throw new Error("Missing payment");
            Object.assign(payment, data);
            return payment;
        },
    );

    const paymentAttemptFindUnique = vi.fn(
        async ({
            where,
        }: {
            where: { id?: string; idempotencyKey?: string };
        }) =>
            where.id
                ? attempts.get(where.id) ?? null
                : [...attempts.values()].find(
                      (attempt) =>
                          attempt.idempotencyKey === where.idempotencyKey,
                  ) ?? null,
    );
    const paymentAttemptFindFirst = vi.fn(
        async ({
            where,
        }: {
            where: {
                paymentId: string;
                status: { in: string[] };
            };
        }) =>
            [...attempts.values()].find(
                (attempt) =>
                    attempt.paymentId === where.paymentId &&
                    where.status.in.includes(attempt.status),
            ) ?? null,
    );
    const paymentAttemptAggregate = vi.fn(
        async ({ where }: { where: { paymentId: string } }) => {
            const numbers = [...attempts.values()]
                .filter((attempt) => attempt.paymentId === where.paymentId)
                .map((attempt) => attempt.attemptNumber);
            return { _max: { attemptNumber: Math.max(0, ...numbers) || null } };
        },
    );
    const paymentAttemptCreate = vi.fn(
        async ({ data }: { data: Record<string, unknown> }) => {
            const attempt = {
                id: `attempt-${++attemptSequence}`,
                providerCheckoutId: null,
                ...data,
            } as (typeof attempts extends Map<string, infer T> ? T : never);
            attempts.set(attempt.id, attempt);
            return attempt;
        },
    );
    const paymentAttemptUpdateMany = vi.fn(
        async ({
            where,
            data,
        }: {
            where: { id: string; status: { in: string[] } };
            data: Record<string, unknown>;
        }) => {
            const attempt = attempts.get(where.id);
            if (!attempt || !where.status.in.includes(attempt.status)) {
                return { count: 0 };
            }
            Object.assign(attempt, data);
            return { count: 1 };
        },
    );
    const paymentAttemptFindUniqueOrThrow = vi.fn(
        async ({ where }: { where: { id: string } }) => {
            const attempt = attempts.get(where.id);
            if (!attempt) throw new Error("Missing attempt");
            return attempt;
        },
    );

    const transactionClient = {
        order: {
            findUnique: vi.fn(
                async ({ where }: { where: { id: string } }) =>
                    orders.get(where.id) ?? null,
            ),
        },
        payment: {
            findUnique: paymentFindUnique,
            upsert: paymentUpsert,
            update: paymentUpdate,
        },
        paymentAttempt: {
            findUnique: paymentAttemptFindUnique,
            findFirst: paymentAttemptFindFirst,
            aggregate: paymentAttemptAggregate,
            create: paymentAttemptCreate,
            updateMany: paymentAttemptUpdateMany,
        },
        $queryRaw: vi.fn(async () => []),
    };
    const prisma = {
        order: {
            findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
                orders.get(where.id) ?? null,
            ),
        },
        payment: { findUnique: paymentFindUnique },
        paymentAttempt: {
            findUnique: paymentAttemptFindUnique,
            updateMany: paymentAttemptUpdateMany,
            findUniqueOrThrow: paymentAttemptFindUniqueOrThrow,
        },
        $transaction: vi.fn(
            (operation: (tx: typeof transactionClient) => Promise<unknown>) => {
                const result = transactionQueue.then(() => operation(transactionClient));
                transactionQueue = result.then(
                    () => undefined,
                    () => undefined,
                );
                return result;
            },
        ),
    };

    const sessionsByKey = new Map<
        string,
        {
            id: string;
            url: string;
            status: "open";
            payment_status: "unpaid";
            payment_intent: string;
            expires_at: number;
        }
    >();
    const createCheckoutSession = vi.fn(
        async (_params: unknown, idempotencyKey: string) => {
            let session = sessionsByKey.get(idempotencyKey);
            if (!session) {
                session = {
                    id: `cs_test_${sessionsByKey.size + 1}`,
                    url: `https://checkout.stripe.test/${sessionsByKey.size + 1}`,
                    status: "open",
                    payment_status: "unpaid",
                    payment_intent: `pi_test_${sessionsByKey.size + 1}`,
                    expires_at: 1_800_000_000,
                };
                sessionsByKey.set(idempotencyKey, session);
            }
            await Promise.resolve();
            return session;
        },
    );
    const retrieveCheckoutSession = vi.fn(
        async (sessionId: string) =>
            [...sessionsByKey.values()].find(
                (session) => session.id === sessionId,
            ) ?? null,
    );
    const stripeProvider = {
        createCheckoutSession,
        retrieveCheckoutSession,
    };

    let module: TestingModule;
    let service: PaymentsService;

    return {
        orders,
        originalOrders,
        payments,
        attempts,
        sessionsByKey,
        createCheckoutSession,
        retrieveCheckoutSession,
        paymentAttemptCreate,
        paymentAttemptFindUnique,
        async init() {
            module = await Test.createTestingModule({
                providers: [
                    PaymentsService,
                    { provide: PrismaService, useValue: prisma },
                    { provide: StripeProvider, useValue: stripeProvider },
                ],
            }).compile();
            service = module.get(PaymentsService);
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

describe("PaymentsService Stripe idempotency", () => {
    let harness: ReturnType<typeof createHarness>;
    let service: PaymentsService;

    beforeEach(async () => {
        harness = createHarness();
        service = await harness.init();
    });

    afterEach(async () => {
        await harness.close();
    });

    it("replays the existing payment and checkout session for the same key", async () => {
        const first = await service.createStripeCheckoutSession(
            "order-1",
            "checkout-key-0001",
        );
        const replay = await service.createStripeCheckoutSession(
            "order-1",
            "checkout-key-0001",
        );

        expect(replay.paymentId).toBe(first.paymentId);
        expect(replay.attemptId).toBe(first.attemptId);
        expect(replay.checkoutSessionId).toBe(first.checkoutSessionId);
        expect(replay.idempotentReplay).toBe(true);
        expect(harness.payments.size).toBe(1);
        expect(harness.attempts.size).toBe(1);
        expect(harness.createCheckoutSession).toHaveBeenCalledTimes(1);
        expect(harness.retrieveCheckoutSession).toHaveBeenCalledWith(
            first.checkoutSessionId,
        );
        expect([...harness.orders.values()]).toEqual(harness.originalOrders);
    });

    it("rejects a different key while the order has an active attempt", async () => {
        await service.createStripeCheckoutSession("order-1", "checkout-key-0001");

        await expect(
            service.createStripeCheckoutSession("order-1", "checkout-key-0002"),
        ).rejects.toBeInstanceOf(ConflictException);

        expect(harness.attempts.size).toBe(1);
        expect(harness.createCheckoutSession).toHaveBeenCalledTimes(1);
    });

    it("rejects reusing a key for a different order", async () => {
        await service.createStripeCheckoutSession("order-1", "checkout-key-0001");

        await expect(
            service.createStripeCheckoutSession("order-2", "checkout-key-0001"),
        ).rejects.toBeInstanceOf(ConflictException);

        expect(harness.payments.size).toBe(1);
        expect(harness.attempts.size).toBe(1);
        expect(harness.createCheckoutSession).toHaveBeenCalledTimes(1);
        expect([...harness.orders.values()]).toEqual(harness.originalOrders);
    });

    it("creates one persisted attempt and one Stripe session for concurrent identical requests", async () => {
        const results = await Promise.all([
            service.createStripeCheckoutSession("order-1", "checkout-key-0001"),
            service.createStripeCheckoutSession("order-1", "checkout-key-0001"),
        ]);

        expect(results[0].attemptId).toBe(results[1].attemptId);
        expect(results[0].checkoutSessionId).toBe(results[1].checkoutSessionId);
        expect(
            results
                .map((result) => result.idempotentReplay)
                .sort((left, right) => String(left).localeCompare(String(right))),
        ).toEqual([false, true]);
        expect(harness.paymentAttemptCreate).toHaveBeenCalledTimes(1);
        expect(harness.attempts.size).toBe(1);
        expect(harness.sessionsByKey.size).toBe(1);
        expect(harness.createCheckoutSession).toHaveBeenCalledTimes(1);
        expect(harness.retrieveCheckoutSession).toHaveBeenCalledTimes(1);
        expect([...harness.orders.values()]).toEqual(harness.originalOrders);
    });

    it("preserves an attempt after an uncertain Stripe response and retries with the same Stripe key", async () => {
        harness.createCheckoutSession
            .mockRejectedValueOnce(new Error("Stripe request timed out"))
            .mockImplementationOnce(async (_params, idempotencyKey) => {
                const session = {
                    id: "cs_test_retried",
                    url: "https://checkout.stripe.test/retried",
                    status: "open" as const,
                    payment_status: "unpaid" as const,
                    payment_intent: "pi_test_retried",
                    expires_at: 1_800_000_000,
                };
                harness.sessionsByKey.set(idempotencyKey, session);
                return session;
            });

        await expect(
            service.createStripeCheckoutSession("order-1", "checkout-key-0001"),
        ).rejects.toBeInstanceOf(BadGatewayException);

        expect(harness.attempts.size).toBe(1);
        expect([...harness.attempts.values()][0].status).toBe("CREATED");

        const retry = await service.createStripeCheckoutSession(
            "order-1",
            "checkout-key-0001",
        );

        expect(retry.attemptId).toBe("attempt-1");
        expect(retry.checkoutSessionId).toBe("cs_test_retried");
        expect(harness.attempts.size).toBe(1);
        expect(harness.paymentAttemptCreate).toHaveBeenCalledTimes(1);
        expect(harness.createCheckoutSession).toHaveBeenCalledTimes(2);
        expect(
            harness.createCheckoutSession.mock.calls[0][1],
        ).toBe(harness.createCheckoutSession.mock.calls[1][1]);
        expect([...harness.orders.values()]).toEqual(harness.originalOrders);
    });

    it("starts a new attempt after a failed payment attempt", async () => {
        await service.createStripeCheckoutSession("order-1", "checkout-key-0001");
        [...harness.payments.values()][0].status = "FAILED";
        [...harness.attempts.values()][0].status = "FAILED";

        const retry = await service.createStripeCheckoutSession(
            "order-1",
            "checkout-key-0002",
        );

        expect(retry.attemptNumber).toBe(2);
        expect(harness.payments.size).toBe(1);
        expect([...harness.payments.values()][0].status).toBe("PENDING");
        expect(harness.attempts.size).toBe(2);
    });
});
