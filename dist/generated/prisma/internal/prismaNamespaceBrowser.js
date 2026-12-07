import * as runtime from "@prisma/client/runtime/index-browser";
export const Decimal = runtime.Decimal;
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
    OrderItem: 'OrderItem'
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
export const SortOrder = {
    asc: 'asc',
    desc: 'desc'
};
export const QueryMode = {
    default: 'default',
    insensitive: 'insensitive'
};
export const NullsOrder = {
    first: 'first',
    last: 'last'
};
//# sourceMappingURL=prismaNamespaceBrowser.js.map