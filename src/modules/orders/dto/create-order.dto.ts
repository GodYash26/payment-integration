import { BadRequestException } from '@nestjs/common';

export const MAX_ORDER_ITEM_COUNT = 50;
export const MAX_ORDER_ITEM_QUANTITY = 99;

export type CreateOrderDto = {
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  customerName?: string;
  customerEmail?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowedKeys: readonly string[],
  fieldName: string,
) {
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    throw new BadRequestException(
      `${fieldName} contains an unsupported field.`,
    );
  }
}

export function parseCreateOrderDto(value: unknown): CreateOrderDto {
  if (!isRecord(value)) {
    throw new BadRequestException('Order body must be an object.');
  }
  rejectUnknownKeys(value, ['items', 'customerName', 'customerEmail'], 'Order');

  if (
    !Array.isArray(value.items) ||
    value.items.length === 0 ||
    value.items.length > MAX_ORDER_ITEM_COUNT
  ) {
    throw new BadRequestException(
      `Order must contain between 1 and ${MAX_ORDER_ITEM_COUNT} items.`,
    );
  }

  const seenProductIds = new Set<string>();
  const items = value.items.map((item, index) => {
    if (!isRecord(item)) {
      throw new BadRequestException(
        `Order item ${index + 1} must be an object.`,
      );
    }
    rejectUnknownKeys(
      item,
      ['productId', 'quantity'],
      `Order item ${index + 1}`,
    );

    const productId =
      typeof item.productId === 'string' ? item.productId.trim() : '';
    if (!productId || productId.length > 128) {
      throw new BadRequestException(
        `Order item ${index + 1} must have a valid product ID.`,
      );
    }
    if (seenProductIds.has(productId)) {
      throw new BadRequestException('Each product may only appear once.');
    }
    seenProductIds.add(productId);

    if (
      typeof item.quantity !== 'number' ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_ORDER_ITEM_QUANTITY
    ) {
      throw new BadRequestException(
        `Order item ${index + 1} quantity must be between 1 and ${MAX_ORDER_ITEM_QUANTITY}.`,
      );
    }

    return { productId, quantity: item.quantity };
  });

  const order: CreateOrderDto = { items };
  if (value.customerName !== undefined) {
    if (
      typeof value.customerName !== 'string' ||
      !value.customerName.trim() ||
      value.customerName.trim().length > 200
    ) {
      throw new BadRequestException(
        'Customer name must be between 1 and 200 characters.',
      );
    }
    order.customerName = value.customerName.trim();
  }

  if (value.customerEmail !== undefined) {
    if (
      typeof value.customerEmail !== 'string' ||
      value.customerEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.customerEmail)
    ) {
      throw new BadRequestException('Customer email must be valid.');
    }
    order.customerEmail = value.customerEmail;
  }

  return order;
}
