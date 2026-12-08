import { BadRequestException } from '@nestjs/common';
import { parseCreateOrderDto } from './create-order.dto.js';

describe('parseCreateOrderDto', () => {
  it('accepts product IDs and bounded integer quantities', () => {
    expect(
      parseCreateOrderDto({
        items: [{ productId: 'product-1', quantity: 2 }],
        customerEmail: 'shopper@example.com',
      }),
    ).toEqual({
      items: [{ productId: 'product-1', quantity: 2 }],
      customerEmail: 'shopper@example.com',
    });
  });

  it('rejects invalid quantities, duplicate products, and client-supplied prices', () => {
    expect(() =>
      parseCreateOrderDto({
        items: [{ productId: 'product-1', quantity: 100 }],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      parseCreateOrderDto({
        items: [
          { productId: 'product-1', quantity: 1 },
          { productId: 'product-1', quantity: 2 },
        ],
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      parseCreateOrderDto({
        items: [{ productId: 'product-1', quantity: 1, priceMinor: 1 }],
      }),
    ).toThrow(BadRequestException);
  });
});
