import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from "@nestjs/common";
import stripe from "stripe";
import { Prisma, type PaymentAttempt } from "../../../generated/prisma/client.js";
import { PrismaService } from "../../../prisma/prisma.service.js";

const STRIPE_CHECKOUT_EVENTS = new Set([
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
]);

const SUCCESSFUL_PAYMENT_STATUSES = new Set([
    "SUCCEEDED",
    "PARTIALLY_REFUNDED",
    "REFUNDED",
]);

const TERMINAL_ATTEMPT_STATUSES = new Set([
    "SUCCEEDED",
    "FAILED",
    "CANCELLED",
    "EXPIRED",
]);

function isPrismaUniqueViolation(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "P2002"
    );
}

function getPaymentIntentId(
    paymentIntent: string | stripe.PaymentIntent | null,
): string | null {
    return typeof paymentIntent === "string"
        ? paymentIntent
        : paymentIntent?.id ?? null;
}

@Injectable()
export class StripeWebhookService {
    constructor(private readonly prisma: PrismaService) { }

    async processEvent(event: stripe.Event): Promise<{
        received: true;
        duplicate: boolean;
        eventId: string;
        status: "PROCESSED" | "IGNORED";
    }> {
        try {
            return await this.prisma.$transaction(async (tx) => {
                const existingEvent =
                    await tx.paymentProviderEvent.findUnique({
                        where: {
                            provider_dedupeKey: {
                                provider: "STRIPE",
                                dedupeKey: event.id,
                            },
                        },
                    });

                if (existingEvent) {
                    return {
                        received: true,
                        duplicate: true,
                        eventId: event.id,
                        status: existingEvent.status === "PROCESSED"
                            ? "PROCESSED"
                            : "IGNORED",
                    };
                }

                const providerEvent =
                    await tx.paymentProviderEvent.create({
                        data: {
                            provider: "STRIPE",
                            source: "WEBHOOK",
                            externalEventId: event.id,
                            dedupeKey: event.id,
                            eventType: event.type,
                            payload: JSON.parse(
                                JSON.stringify(event),
                            ) as Prisma.InputJsonValue,
                        },
                    });

                if (!STRIPE_CHECKOUT_EVENTS.has(event.type)) {
                    await tx.paymentProviderEvent.update({
                        where: { id: providerEvent.id },
                        data: {
                            status: "IGNORED",
                            processedAt: new Date(),
                        },
                    });
                    return {
                        received: true,
                        duplicate: false,
                        eventId: event.id,
                        status: "IGNORED",
                    };
                }

                const session = event.data.object as stripe.Checkout.Session;
                if (
                    !session.id ||
                    !Number.isSafeInteger(session.amount_total) ||
                    session.amount_total === null ||
                    typeof session.currency !== "string"
                ) {
                    throw new BadRequestException(
                        "Stripe Checkout event has incomplete payment details",
                    );
                }

                const metadataAttemptId = session.metadata?.paymentAttemptId;
                let attempt: PaymentAttempt | null;
                if (metadataAttemptId) {
                    attempt = await tx.paymentAttempt.findUnique({
                        where: { id: metadataAttemptId },
                    });
                } else {
                    attempt = await tx.paymentAttempt.findFirst({
                        where: {
                            provider: "STRIPE",
                            providerCheckoutId: session.id,
                        },
                    });
                }

                if (!attempt || attempt.provider !== "STRIPE") {
                    throw new NotFoundException(
                        "Stripe Checkout event does not match a payment attempt",
                    );
                }

                if (
                    (session.metadata?.paymentId &&
                        session.metadata.paymentId !== attempt.paymentId) ||
                    (attempt.providerCheckoutId &&
                        attempt.providerCheckoutId !== session.id)
                ) {
                    throw new ConflictException(
                        "Stripe Checkout event does not match the stored payment attempt",
                    );
                }

                const payment = await tx.payment.findUnique({
                    where: { id: attempt.paymentId },
                });
                if (!payment) {
                    throw new NotFoundException(
                        "Payment for Stripe Checkout event was not found",
                    );
                }
                const order = await tx.order.findUnique({
                    where: { id: payment.orderId },
                });
                if (!order) {
                    throw new NotFoundException(
                        "Order for Stripe Checkout event was not found",
                    );
                }

                if (
                    (session.client_reference_id &&
                        session.client_reference_id !== order.id) ||
                    (session.metadata?.orderId &&
                        session.metadata.orderId !== order.id) ||
                    attempt.amountMinor !== payment.amountMinor ||
                    payment.amountMinor !== session.amount_total ||
                    attempt.currency.toUpperCase() !==
                        payment.currency.toUpperCase() ||
                    payment.currency.toUpperCase() !==
                        session.currency.toUpperCase()
                ) {
                    throw new ConflictException(
                        "Stripe Checkout amount or order does not match the payment",
                    );
                }

                await tx.$queryRaw<Array<{ id: string }>>`
                    SELECT "id"
                    FROM "Payment"
                    WHERE "id" = ${payment.id}
                    FOR UPDATE
                `;

                const lockedPayment = await tx.payment.findUnique({
                    where: { id: payment.id },
                });
                const lockedAttempt = await tx.paymentAttempt.findUnique({
                    where: { id: attempt.id },
                });
                const lockedOrder = await tx.order.findUnique({
                    where: { id: order.id },
                });
                if (!lockedPayment || !lockedAttempt || !lockedOrder) {
                    throw new NotFoundException(
                        "Payment state changed while processing Stripe event",
                    );
                }

                const paid = session.payment_status === "paid";
                if (
                    !paid &&
                    (SUCCESSFUL_PAYMENT_STATUSES.has(lockedPayment.status) ||
                        lockedOrder.status === "PAID" ||
                        lockedOrder.status === "FULFILLED" ||
                        TERMINAL_ATTEMPT_STATUSES.has(lockedAttempt.status) ||
                        (event.type ===
                            "checkout.session.async_payment_succeeded" &&
                            session.payment_status !== "paid"))
                ) {
                    await tx.paymentProviderEvent.update({
                        where: { id: providerEvent.id },
                        data: {
                            paymentId: lockedPayment.id,
                            attemptId: lockedAttempt.id,
                            status: "IGNORED",
                            processedAt: new Date(),
                        },
                    });
                    return {
                        received: true,
                        duplicate: false,
                        eventId: event.id,
                        status: "IGNORED",
                    };
                }

                if (!paid && session.payment_status !== "unpaid") {
                    await tx.paymentProviderEvent.update({
                        where: { id: providerEvent.id },
                        data: {
                            paymentId: lockedPayment.id,
                            attemptId: lockedAttempt.id,
                            status: "IGNORED",
                            processedAt: new Date(),
                        },
                    });
                    return {
                        received: true,
                        duplicate: false,
                        eventId: event.id,
                        status: "IGNORED",
                    };
                }

                const latestAttempt = await tx.paymentAttempt.findFirst({
                    where: { paymentId: lockedPayment.id },
                    orderBy: { attemptNumber: "desc" },
                });
                const isLatestAttempt = latestAttempt?.id === lockedAttempt.id;
                const terminalFailure =
                    event.type ===
                    "checkout.session.async_payment_failed";
                const expired =
                    event.type === "checkout.session.expired";
                const attemptStatus:
                    | "SUCCEEDED"
                    | "FAILED"
                    | "EXPIRED"
                    | "PROCESSING" = paid
                    ? "SUCCEEDED"
                    : terminalFailure
                      ? "FAILED"
                      : expired
                        ? "EXPIRED"
                        : "PROCESSING";
                const transactionStatus:
                    | "SUCCEEDED"
                    | "FAILED"
                    | "PENDING" = paid
                    ? "SUCCEEDED"
                    : terminalFailure || expired
                      ? "FAILED"
                      : "PENDING";
                const paymentIntentId = getPaymentIntentId(
                    session.payment_intent,
                );
                const now = new Date();

                await tx.paymentAttempt.update({
                    where: { id: lockedAttempt.id },
                    data: {
                        providerCheckoutId: session.id,
                        providerPaymentId: paymentIntentId,
                        providerStatus: session.payment_status,
                        status: attemptStatus,
                        ...(paid || terminalFailure || expired
                            ? { completedAt: now }
                            : {}),
                        ...(session.expires_at
                            ? {
                                  expiresAt: new Date(
                                      session.expires_at * 1000,
                                  ),
                              }
                            : {}),
                    },
                });

                if (paid || isLatestAttempt) {
                    await tx.payment.update({
                        where: { id: lockedPayment.id },
                        data: {
                            status: paid
                                ? "SUCCEEDED"
                                : terminalFailure
                                  ? "FAILED"
                                  : expired
                                    ? "EXPIRED"
                                    : "PROCESSING",
                            ...(paid ? { paidAt: now } : {}),
                        },
                    });
                }

                const providerOperationId =
                    paymentIntentId ?? session.id;
                const transactionData = {
                    paymentId: lockedPayment.id,
                    attemptId: lockedAttempt.id,
                    provider: "STRIPE",
                    type: "PAYMENT" as const,
                    status: transactionStatus,
                    amountMinor: session.amount_total,
                    currency: session.currency.toUpperCase(),
                    providerOperationId,
                    providerStatus: session.payment_status,
                    idempotencyKey: `stripe-session:${session.id}`,
                    occurredAt: new Date(event.created * 1000),
                };
                await tx.paymentTransaction.upsert({
                    where: {
                        provider_providerOperationId: {
                            provider: "STRIPE",
                            providerOperationId,
                        },
                    },
                    create: transactionData,
                    update: {
                        attemptId: lockedAttempt.id,
                        status: transactionStatus,
                        providerStatus: session.payment_status,
                        occurredAt: new Date(event.created * 1000),
                    },
                });

                if (paid && lockedOrder.status === "PENDING_PAYMENT") {
                    await tx.order.updateMany({
                        where: {
                            id: lockedOrder.id,
                            status: "PENDING_PAYMENT",
                        },
                        data: { status: "PAID" },
                    });
                }

                await tx.paymentProviderEvent.update({
                    where: { id: providerEvent.id },
                    data: {
                        paymentId: lockedPayment.id,
                        attemptId: lockedAttempt.id,
                        status: "PROCESSED",
                        processedAt: now,
                    },
                });

                return {
                    received: true,
                    duplicate: false,
                    eventId: event.id,
                    status: "PROCESSED",
                };
            });
        } catch (error) {
            if (!isPrismaUniqueViolation(error)) {
                throw error;
            }

            const existingEvent =
                await this.prisma.paymentProviderEvent.findUnique({
                    where: {
                        provider_dedupeKey: {
                            provider: "STRIPE",
                            dedupeKey: event.id,
                        },
                    },
                });
            if (!existingEvent) {
                throw error;
            }

            return {
                received: true,
                duplicate: true,
                eventId: event.id,
                status: existingEvent.status === "PROCESSED"
                    ? "PROCESSED"
                    : "IGNORED",
            };
        }
    }
}
