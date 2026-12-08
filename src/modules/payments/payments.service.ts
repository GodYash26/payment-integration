
import { createHash } from "node:crypto";

import {
    BadGatewayException,
    BadRequestException,
    ConflictException,
    Injectable,
    Logger,
    NotFoundException,
} from "@nestjs/common";

import { PrismaService } from "../../prisma/prisma.service.js";
import { StripeProvider } from "./providers/stripe/stripe.provider.js";

function isPrismaUniqueViolation(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
    );
}

@Injectable()
export class PaymentsService {
    private readonly logger = new Logger(PaymentsService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly stripeProvider: StripeProvider,
    ) { }

    async createStripeCheckoutSession(
        orderId: string,
        clientIdempotencyKey: string,
    ): Promise<{
        paymentId: string;
        attemptId: string;
        attemptNumber: number;
        provider: "STRIPE";
        amountMinor: number;
        currency: string;
        checkoutSessionId: string;
        checkoutUrl: string | null;
        sessionStatus: string | null;
        providerPaymentStatus: string | null;
        attemptStatus: string;
        idempotentReplay: boolean;
    }> {
        // ----------------------------------------
        // 1. Fetch and validate the order
        // ----------------------------------------

        const order = await this.prisma.order.findUnique({
            where: { id: orderId },
            include: { items: true },
        });

        if (!order) {
            throw new NotFoundException("Order not found");
        }

        if (
            !Number.isSafeInteger(order.totalMinor) ||
            order.totalMinor <= 0
        ) {
            throw new BadRequestException("Invalid order amount");
        }

        const currency = order.currency.toUpperCase();

        if (!/^[A-Z]{3}$/.test(currency)) {
            throw new BadRequestException("Invalid order currency");
        }

        if (order.items.length === 0) {
            throw new BadRequestException("Order contains no items");
        }

        // ----------------------------------------
        // 2. Build Stripe line items from database
        // ----------------------------------------

        const lineItems = order.items.map((item) => {
            if (
                !Number.isSafeInteger(item.unitPriceMinor) ||
                item.unitPriceMinor <= 0 ||
                !Number.isSafeInteger(item.quantity) ||
                item.quantity < 1 ||
                item.quantity > 99 ||
                !Number.isSafeInteger(item.lineTotalMinor) ||
                item.lineTotalMinor !== item.unitPriceMinor * item.quantity
            ) {
                throw new BadRequestException(
                    "Invalid order item pricing",
                );
            }

            return {
                price_data: {
                    currency: currency.toLowerCase(),

                    product_data: {
                        name: item.productName,
                    },

                    unit_amount: item.unitPriceMinor,
                },

                quantity: item.quantity,
            };
        });

        const calculatedTotal = order.items.reduce(
            (total, item) => total + item.lineTotalMinor,
            0,
        );

        if (
            !Number.isSafeInteger(calculatedTotal) ||
            calculatedTotal !== order.totalMinor
        ) {
            throw new ConflictException(
                "Order total does not match item totals",
            );
        }

        // ----------------------------------------
        // 3. Generate request fingerprint
        // ----------------------------------------

        const fingerprintPayload = {
            orderId: order.id,
            provider: "STRIPE",
            amountMinor: order.totalMinor,
            currency,
            customerEmail: order.customerEmail,

            items: [...order.items]
                .sort((a, b) => a.id.localeCompare(b.id))
                .map((item) => ({
                    id: item.id,
                    productName: item.productName,
                    unitPriceMinor: item.unitPriceMinor,
                    quantity: item.quantity,
                    lineTotalMinor: item.lineTotalMinor,
                })),
        };

        const requestFingerprint = createHash("sha256")
            .update(JSON.stringify(fingerprintPayload))
            .digest("hex");

        // ----------------------------------------
        // 4. Create or retrieve PaymentAttempt
        // ----------------------------------------

        const prepareAttempt = () =>
            this.prisma.$transaction(
                async (tx) => {
                    // First check whether this exact request
                    // has already created a PaymentAttempt.

                    const existingAttempt =
                        await tx.paymentAttempt.findUnique({
                            where: {
                                idempotencyKey: clientIdempotencyKey,
                            },
                        });

                    if (existingAttempt) {
                        if (
                            existingAttempt.provider !== "STRIPE" ||
                            existingAttempt.requestFingerprint !== requestFingerprint ||
                            existingAttempt.paymentId === ""
                        ) {
                            throw new ConflictException(
                                "Idempotency key was reused with different request data",
                            );
                        }

                        const existingPayment =
                            await tx.payment.findUnique({
                                where: { id: existingAttempt.paymentId },
                            });

                        if (!existingPayment || existingPayment.orderId !== order.id) {
                            throw new ConflictException(
                                "Existing payment attempt does not match this order",
                            );
                        }

                        return {
                            payment: existingPayment,
                            attempt: existingAttempt,
                            reused: true,
                        };
                    }

                    // Only new attempts require an unpaid order.

                    if (order.status !== "PENDING_PAYMENT") {
                        throw new ConflictException(
                            "Order is not available for payment",
                        );
                    }

                    // Create the overall payment obligation
                    // if this order does not have one already.

                    let payment = await tx.payment.upsert({
                        where: {
                            orderId_purpose_sequence: {
                                orderId: order.id,
                                purpose: "ORDER_TOTAL",
                                sequence: 1,
                            },
                        },

                        create: {
                            orderId: order.id,
                            purpose: "ORDER_TOTAL",
                            sequence: 1,
                            amountMinor: order.totalMinor,
                            currency,
                            status: "PENDING",
                        },

                        update: {},
                    });

                    // Lock this payment row.
                    // This serializes concurrent attempts for this payment.

                    await tx.$queryRaw<Array<{ id: string }>>`
            SELECT "id"
            FROM "Payment"
            WHERE "id" = ${payment.id}
            FOR UPDATE
          `;

                    const lockedPayment = await tx.payment.findUnique({
                        where: { id: payment.id },
                    });
                    if (!lockedPayment) {
                        throw new NotFoundException(
                            "Payment is no longer available",
                        );
                    }

                    // Check again after obtaining the lock.
                    // Another request might have created the attempt.

                    const attemptAfterLock =
                        await tx.paymentAttempt.findUnique({
                            where: {
                                idempotencyKey: clientIdempotencyKey,
                            },
                        });

                    if (attemptAfterLock) {
                        if (
                            attemptAfterLock.provider !== "STRIPE" ||
                            attemptAfterLock.requestFingerprint !== requestFingerprint
                        ) {
                            throw new ConflictException(
                                "Idempotency key was reused with different request data",
                            );
                        }

                        return {
                            payment,
                            attempt: attemptAfterLock,
                            reused: true,
                        };
                    }

                    // Recheck the order state after acquiring the lock.

                    const currentOrder = await tx.order.findUnique({
                        where: { id: order.id },
                        select: {
                            status: true,
                            totalMinor: true,
                            currency: true,
                        },
                    });

                    if (
                        !currentOrder ||
                        currentOrder.status !== "PENDING_PAYMENT"
                    ) {
                        throw new ConflictException(
                            "Order is no longer available for payment",
                        );
                    }

                    if (
                        currentOrder.totalMinor !== order.totalMinor ||
                        currentOrder.currency.toUpperCase() !== currency
                    ) {
                        throw new ConflictException(
                            "Order amount or currency changed during checkout",
                        );
                    }

                    if (
                        lockedPayment.amountMinor !== order.totalMinor ||
                        lockedPayment.currency.toUpperCase() !== currency
                    ) {
                        throw new ConflictException(
                            "Existing payment amount does not match the order",
                        );
                    }

                    // Prevent a different idempotency key from
                    // creating another active checkout session.

                    const activeAttempt =
                        await tx.paymentAttempt.findFirst({
                            where: {
                                paymentId: payment.id,

                                status: {
                                    in: [
                                        "CREATED",
                                        "INITIATED",
                                        "REQUIRES_ACTION",
                                        "PROCESSING",
                                        "AUTHORIZED",
                                        "UNKNOWN",
                                    ],
                                },
                            },

                            orderBy: {
                                attemptNumber: "desc",
                            },
                        });

                    if (activeAttempt) {
                        throw new ConflictException(
                            "An active payment attempt already exists. Reuse its Idempotency-Key.",
                        );
                    }

                    if (
                        lockedPayment.status === "FAILED" ||
                        lockedPayment.status === "CANCELLED" ||
                        lockedPayment.status === "EXPIRED"
                    ) {
                        payment = await tx.payment.update({
                            where: { id: lockedPayment.id },
                            data: {
                                status: "PENDING",
                                paidAt: null,
                            },
                        });
                    } else if (lockedPayment.status !== "PENDING") {
                        throw new ConflictException(
                            "Payment is not available for another attempt",
                        );
                    }

                    // Calculate the next attempt number.

                    const aggregate =
                        await tx.paymentAttempt.aggregate({
                            where: {
                                paymentId: payment.id,
                            },

                            _max: {
                                attemptNumber: true,
                            },
                        });

                    const attemptNumber =
                        (aggregate._max.attemptNumber ?? 0) + 1;

                    // Persist the attempt BEFORE contacting Stripe.

                    const attempt = await tx.paymentAttempt.create({
                        data: {
                            paymentId: payment.id,

                            provider: "STRIPE",
                            attemptNumber,

                            amountMinor: order.totalMinor,
                            currency,

                            status: "CREATED",

                            idempotencyKey: clientIdempotencyKey,
                            requestFingerprint,
                        },
                    });

                    return {
                        payment,
                        attempt,
                        reused: false,
                    };
                },

                {
                    maxWait: 5000,
                    timeout: 10000,
                },
            );

        type PreparedAttempt = Awaited<
            ReturnType<typeof prepareAttempt>
        >;

        let prepared: PreparedAttempt;

        try {
            prepared = await prepareAttempt();
        } catch (error) {
            // Handle a concurrent unique-key insertion.
            // Reuse its existing record if it belongs to
            // this exact checkout request.

            if (!isPrismaUniqueViolation(error)) {
                throw error;
            }

            const existingAttempt =
                await this.prisma.paymentAttempt.findUnique({
                    where: {
                        idempotencyKey: clientIdempotencyKey,
                    },
                });

            if (
                !existingAttempt ||
                existingAttempt.provider !== "STRIPE" ||
                existingAttempt.requestFingerprint !== requestFingerprint
            ) {
                throw new ConflictException(
                    "A conflicting idempotency request exists",
                );
            }

            const existingPayment =
                await this.prisma.payment.findUnique({
                    where: { id: existingAttempt.paymentId },
                });

            if (!existingPayment || existingPayment.orderId !== order.id) {
                throw new ConflictException(
                    "Idempotency key belongs to another order",
                );
            }

            prepared = {
                payment: existingPayment,
                attempt: existingAttempt,
                reused: true,
            };
        }

        // ----------------------------------------
        // 5. Prepare Stripe Checkout Session
        // ----------------------------------------

        const frontendUrl = (
            process.env.FRONTEND_URL ?? "http://localhost:3000"
        ).replace(/\/+$/, "");

        const checkoutParams = {
            mode: "payment" as const,

            line_items: lineItems,

            success_url:
                `${frontendUrl}/checkout/success` +
                "?session_id={CHECKOUT_SESSION_ID}",

            cancel_url: `${frontendUrl}/checkout/cancel`,

            client_reference_id: order.id,

            metadata: {
                orderId: order.id,
                orderNumber: order.orderNumber,
                paymentId: prepared.payment.id,
                paymentAttemptId: prepared.attempt.id,
            },

            payment_intent_data: {
                metadata: {
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    paymentId: prepared.payment.id,
                    paymentAttemptId: prepared.attempt.id,
                },
            },

            ...(order.customerEmail
                ? { customer_email: order.customerEmail }
                : {}),
        };

        // The Stripe key is derived from the persisted
        // internal attempt ID, so every retry uses the same key.

        const stripeIdempotencyKey =
            `payment-attempt:${prepared.attempt.id}:checkout-session:v1`;

        // ----------------------------------------
        // 6. Create OR retrieve the Stripe Session
        // ----------------------------------------

        const session = await this.prisma.$transaction(
            async (tx) => {
                await tx.$queryRaw<Array<{ id: string }>>`
                    SELECT "id"
                    FROM "PaymentAttempt"
                    WHERE "id" = ${prepared.attempt.id}
                    FOR UPDATE
                `;

                const lockedAttempt =
                    await tx.paymentAttempt.findUnique({
                        where: { id: prepared.attempt.id },
                    });
                if (!lockedAttempt) {
                    throw new NotFoundException(
                        "Payment attempt is no longer available",
                    );
                }

                let session: Awaited<
                    ReturnType<StripeProvider["retrieveCheckoutSession"]>
                >;
                try {
                    session = lockedAttempt.providerCheckoutId
                        ? await this.stripeProvider.retrieveCheckoutSession(
                              lockedAttempt.providerCheckoutId,
                          )
                        : await this.stripeProvider.createCheckoutSession(
                              checkoutParams,
                              stripeIdempotencyKey,
                          );
                } catch (error) {
                    this.logger.error(
                        "Stripe Checkout Session request failed",
                        error instanceof Error ? error.stack : undefined,
                    );

                    // The persisted attempt survives this transaction rollback.
                    // Retrying the same key reuses its Stripe idempotency key.
                    throw new BadGatewayException(
                        "Stripe checkout could not be completed. Retry with the same Idempotency-Key.",
                    );
                }

                const paymentIntentId =
                    typeof session.payment_intent === "string"
                        ? session.payment_intent
                        : session.payment_intent?.id ?? null;

                await tx.paymentAttempt.updateMany({
                    where: {
                        id: lockedAttempt.id,
                        status: {
                            in: ["CREATED", "INITIATED", "UNKNOWN"],
                        },
                    },
                    data: {
                        status: "INITIATED",
                        providerCheckoutId: session.id,
                        providerPaymentId: paymentIntentId,
                        providerStatus: session.status,
                        initiatedAt: lockedAttempt.initiatedAt ?? new Date(),
                        expiresAt: session.expires_at
                            ? new Date(session.expires_at * 1000)
                            : null,
                    },
                });

                return session;
            },
            {
                maxWait: 5000,
                timeout: 90_000,
            },
        );

        const savedAttempt =
            await this.prisma.paymentAttempt.findUniqueOrThrow({
                where: {
                    id: prepared.attempt.id,
                },
            });

        // ----------------------------------------
        // 8. Return normalized response
        // ----------------------------------------

        return {
            paymentId: prepared.payment.id,

            attemptId: savedAttempt.id,
            attemptNumber: savedAttempt.attemptNumber,

            provider: "STRIPE",

            amountMinor: savedAttempt.amountMinor,
            currency: savedAttempt.currency,

            checkoutSessionId: session.id,
            checkoutUrl: session.url,

            sessionStatus: session.status,
            providerPaymentStatus: session.payment_status,

            attemptStatus: savedAttempt.status,

            idempotentReplay: prepared.reused,
        };
    }

}
