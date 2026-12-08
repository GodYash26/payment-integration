export declare const OrderStatus: {
    readonly PENDING_PAYMENT: "PENDING_PAYMENT";
    readonly PAID: "PAID";
    readonly CANCELLED: "CANCELLED";
    readonly EXPIRED: "EXPIRED";
    readonly FULFILLED: "FULFILLED";
};
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];
export declare const PaymentPurpose: {
    readonly ORDER_TOTAL: "ORDER_TOTAL";
    readonly DEPOSIT: "DEPOSIT";
    readonly BALANCE: "BALANCE";
    readonly ADJUSTMENT: "ADJUSTMENT";
};
export type PaymentPurpose = (typeof PaymentPurpose)[keyof typeof PaymentPurpose];
export declare const PaymentStatus: {
    readonly PENDING: "PENDING";
    readonly PROCESSING: "PROCESSING";
    readonly AUTHORIZED: "AUTHORIZED";
    readonly SUCCEEDED: "SUCCEEDED";
    readonly PARTIALLY_REFUNDED: "PARTIALLY_REFUNDED";
    readonly REFUNDED: "REFUNDED";
    readonly FAILED: "FAILED";
    readonly CANCELLED: "CANCELLED";
    readonly EXPIRED: "EXPIRED";
};
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];
export declare const PaymentAttemptStatus: {
    readonly CREATED: "CREATED";
    readonly INITIATED: "INITIATED";
    readonly REQUIRES_ACTION: "REQUIRES_ACTION";
    readonly PROCESSING: "PROCESSING";
    readonly AUTHORIZED: "AUTHORIZED";
    readonly SUCCEEDED: "SUCCEEDED";
    readonly FAILED: "FAILED";
    readonly CANCELLED: "CANCELLED";
    readonly EXPIRED: "EXPIRED";
    readonly UNKNOWN: "UNKNOWN";
};
export type PaymentAttemptStatus = (typeof PaymentAttemptStatus)[keyof typeof PaymentAttemptStatus];
export declare const PaymentTransactionType: {
    readonly PAYMENT: "PAYMENT";
    readonly AUTHORIZATION: "AUTHORIZATION";
    readonly CAPTURE: "CAPTURE";
    readonly VOID: "VOID";
    readonly REFUND: "REFUND";
    readonly REVERSAL: "REVERSAL";
    readonly CHARGEBACK: "CHARGEBACK";
};
export type PaymentTransactionType = (typeof PaymentTransactionType)[keyof typeof PaymentTransactionType];
export declare const PaymentTransactionStatus: {
    readonly PENDING: "PENDING";
    readonly SUCCEEDED: "SUCCEEDED";
    readonly FAILED: "FAILED";
};
export type PaymentTransactionStatus = (typeof PaymentTransactionStatus)[keyof typeof PaymentTransactionStatus];
export declare const RefundStatus: {
    readonly PENDING: "PENDING";
    readonly PROCESSING: "PROCESSING";
    readonly SUCCEEDED: "SUCCEEDED";
    readonly FAILED: "FAILED";
    readonly CANCELLED: "CANCELLED";
};
export type RefundStatus = (typeof RefundStatus)[keyof typeof RefundStatus];
export declare const ProviderEventSource: {
    readonly WEBHOOK: "WEBHOOK";
    readonly RETURN_CALLBACK: "RETURN_CALLBACK";
    readonly STATUS_CHECK: "STATUS_CHECK";
};
export type ProviderEventSource = (typeof ProviderEventSource)[keyof typeof ProviderEventSource];
export declare const ProviderEventStatus: {
    readonly RECEIVED: "RECEIVED";
    readonly PROCESSING: "PROCESSING";
    readonly PROCESSED: "PROCESSED";
    readonly FAILED: "FAILED";
    readonly IGNORED: "IGNORED";
};
export type ProviderEventStatus = (typeof ProviderEventStatus)[keyof typeof ProviderEventStatus];
