import * as runtime from "@prisma/client/runtime/client";
export const PrismaClientKnownRequestError = runtime.PrismaClientKnownRequestError;
export const PrismaClientUnknownRequestError = runtime.PrismaClientUnknownRequestError;
export const PrismaClientRustPanicError = runtime.PrismaClientRustPanicError;
export const PrismaClientInitializationError = runtime.PrismaClientInitializationError;
export const PrismaClientValidationError = runtime.PrismaClientValidationError;
export const sql = runtime.sqltag;
export const empty = runtime.empty;
export const join = runtime.join;
export const raw = runtime.raw;
export const Sql = runtime.Sql;
export const Decimal = runtime.Decimal;
export const getExtensionContext = runtime.Extensions.getExtensionContext;
export const prismaVersion = {
    client: "7.10.1",
    engine: "d1b3f377ca835d73fd50954a5e22128b9ebdd6b8"
};
export const NullTypes = {
    DbNull: runtime.NullTypes.DbNull,
    JsonNull: runtime.NullTypes.JsonNull,
    AnyNull: runtime.NullTypes.AnyNull,
};
export const DbNull = runtime.DbNull;
export const JsonNull = runtime.JsonNull;
export const AnyNull = runtime.AnyNull;
export const ModelName = {
    Product: 'Product',
    Order: 'Order',
    OrderItem: 'OrderItem',
    Payment: 'Payment',
    PaymentAttempt: 'PaymentAttempt',
    PaymentTransaction: 'PaymentTransaction',
    Refund: 'Refund',
    PaymentProviderEvent: 'PaymentProviderEvent'
};
export const TransactionIsolationLevel = runtime.makeStrictEnum({
    ReadUncommitted: 'ReadUncommitted',
    ReadCommitted: 'ReadCommitted',
    RepeatableRead: 'RepeatableRead',
    Serializable: 'Serializable'
});
export const ProductScalarFieldEnum = {
    id: 'id',
    sku: 'sku',
    slug: 'slug',
    name: 'name',
    description: 'description',
    category: 'category',
    priceMinor: 'priceMinor',
    currency: 'currency',
    imageUrl: 'imageUrl',
    imageAlt: 'imageAlt',
    isActive: 'isActive',
    sortOrder: 'sortOrder',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const OrderScalarFieldEnum = {
    id: 'id',
    orderNumber: 'orderNumber',
    customerName: 'customerName',
    customerEmail: 'customerEmail',
    currency: 'currency',
    subtotalMinor: 'subtotalMinor',
    discountMinor: 'discountMinor',
    taxMinor: 'taxMinor',
    shippingMinor: 'shippingMinor',
    totalMinor: 'totalMinor',
    status: 'status',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const OrderItemScalarFieldEnum = {
    id: 'id',
    orderId: 'orderId',
    productId: 'productId',
    productName: 'productName',
    productSku: 'productSku',
    productImageUrl: 'productImageUrl',
    unitPriceMinor: 'unitPriceMinor',
    quantity: 'quantity',
    lineTotalMinor: 'lineTotalMinor',
    createdAt: 'createdAt'
};
export const PaymentScalarFieldEnum = {
    id: 'id',
    orderId: 'orderId',
    purpose: 'purpose',
    sequence: 'sequence',
    amountMinor: 'amountMinor',
    currency: 'currency',
    status: 'status',
    idempotencyKey: 'idempotencyKey',
    paidAt: 'paidAt',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const PaymentAttemptScalarFieldEnum = {
    id: 'id',
    paymentId: 'paymentId',
    provider: 'provider',
    attemptNumber: 'attemptNumber',
    amountMinor: 'amountMinor',
    currency: 'currency',
    status: 'status',
    idempotencyKey: 'idempotencyKey',
    requestFingerprint: 'requestFingerprint',
    providerReference: 'providerReference',
    providerCheckoutId: 'providerCheckoutId',
    providerPaymentId: 'providerPaymentId',
    providerStatus: 'providerStatus',
    lastFailureCode: 'lastFailureCode',
    lastFailureMessage: 'lastFailureMessage',
    expiresAt: 'expiresAt',
    initiatedAt: 'initiatedAt',
    completedAt: 'completedAt',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const PaymentTransactionScalarFieldEnum = {
    id: 'id',
    paymentId: 'paymentId',
    attemptId: 'attemptId',
    provider: 'provider',
    type: 'type',
    status: 'status',
    amountMinor: 'amountMinor',
    currency: 'currency',
    providerOperationId: 'providerOperationId',
    providerStatus: 'providerStatus',
    idempotencyKey: 'idempotencyKey',
    occurredAt: 'occurredAt',
    createdAt: 'createdAt'
};
export const RefundScalarFieldEnum = {
    id: 'id',
    paymentId: 'paymentId',
    attemptId: 'attemptId',
    transactionId: 'transactionId',
    provider: 'provider',
    providerRefundId: 'providerRefundId',
    amountMinor: 'amountMinor',
    currency: 'currency',
    status: 'status',
    idempotencyKey: 'idempotencyKey',
    reason: 'reason',
    failureCode: 'failureCode',
    failureMessage: 'failureMessage',
    requestedAt: 'requestedAt',
    completedAt: 'completedAt',
    createdAt: 'createdAt',
    updatedAt: 'updatedAt'
};
export const PaymentProviderEventScalarFieldEnum = {
    id: 'id',
    provider: 'provider',
    source: 'source',
    externalEventId: 'externalEventId',
    dedupeKey: 'dedupeKey',
    eventType: 'eventType',
    paymentId: 'paymentId',
    attemptId: 'attemptId',
    status: 'status',
    payload: 'payload',
    processingAttempts: 'processingAttempts',
    lastError: 'lastError',
    receivedAt: 'receivedAt',
    processedAt: 'processedAt'
};
export const SortOrder = {
    asc: 'asc',
    desc: 'desc'
};
export const NullableJsonNullValueInput = {
    DbNull: DbNull,
    JsonNull: JsonNull
};
export const QueryMode = {
    default: 'default',
    insensitive: 'insensitive'
};
export const NullsOrder = {
    first: 'first',
    last: 'last'
};
export const JsonNullValueFilter = {
    DbNull: DbNull,
    JsonNull: JsonNull,
    AnyNull: AnyNull
};
export const defineExtension = runtime.Extensions.defineExtension;
//# sourceMappingURL=prismaNamespace.js.map