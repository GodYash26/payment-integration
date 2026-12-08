import "dotenv/config";
import Stripe from "stripe";

const secretKey = process.env.STRIPE_SECRET_KEY;

if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is missing");
}

const stripe = new Stripe(secretKey);

async function main() {
    const sessionId = process.argv[2];

    if (!sessionId || !sessionId.startsWith("cs_test_")) {
        throw new Error(
            "Provide a valid Stripe test Checkout Session ID",
        );
    }

    console.log("Retrieving Checkout Session...");

    const session = await stripe.checkout.sessions.retrieve(
        sessionId,
    );

    const paymentIntentId =
        typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

    console.log("\n===== STRIPE PAYMENT DETAILS =====");

    console.log({
        sessionId: session.id,
        sessionStatus: session.status,
        paymentStatus: session.payment_status,
        amount: session.amount_total,
        currency: session.currency,
        paymentIntentId,
    });
}

main().catch((error: unknown) => {
    console.error("Payment verification failed:", error);
    process.exitCode = 1;
});