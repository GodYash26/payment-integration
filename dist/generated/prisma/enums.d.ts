export declare const OrderStatus: {
    readonly PENDING_PAYMENT: "PENDING_PAYMENT";
    readonly PAID: "PAID";
    readonly CANCELLED: "CANCELLED";
    readonly EXPIRED: "EXPIRED";
    readonly FULFILLED: "FULFILLED";
};
export type OrderStatus = (typeof OrderStatus)[keyof typeof OrderStatus];
