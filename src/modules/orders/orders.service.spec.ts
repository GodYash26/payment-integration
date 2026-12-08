import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { OrdersService } from './orders.service.js';

describe('OrdersService', () => {
  const findMany = vi.fn();
  const create = vi.fn();
  const transaction = {
    product: { findMany },
    order: { create },
  };
  const runTransaction = vi.fn(
    async (operation: (tx: typeof transaction) => Promise<unknown>) =>
      operation(transaction),
  );
  let ordersService: OrdersService;

  beforeEach(async () => {
    findMany.mockReset();
    create.mockReset();
    runTransaction.mockClear();

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        {
          provide: PrismaService,
          useValue: { $transaction: runTransaction },
        },
      ],
    }).compile();

    ordersService = app.get(OrdersService);
  });

  it('rejects invalid quantities before opening a database transaction', async () => {
    await expect(
      ordersService.createOrder({
        items: [{ productId: 'product-1', quantity: 0 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(runTransaction).not.toHaveBeenCalled();
  });

  it('rejects products that are missing or inactive', async () => {
    findMany.mockResolvedValue([]);

    await expect(
      ordersService.createOrder({
        items: [{ productId: 'product-1', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(create).not.toHaveBeenCalled();
  });

  it('uses database prices and persists their snapshots in the order transaction', async () => {
    findMany.mockResolvedValue([
      {
        id: 'product-1',
        name: 'Travel Bag',
        sku: 'BAG-1',
        imageUrl: '/bag.jpg',
        priceMinor: 3000,
        currency: 'USD',
      },
    ]);
    const response = {
      id: 'order-id',
      orderNumber: 'ORD-2026-ABC123',
      currency: 'USD',
      subtotalMinor: 6000,
      taxMinor: 0,
      totalMinor: 6000,
      status: 'PENDING_PAYMENT',
    };
    create.mockResolvedValue(response);

    await expect(
      ordersService.createOrder({
        items: [{ productId: 'product-1', quantity: 2 }],
      }),
    ).resolves.toEqual(response);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['product-1'] }, isActive: true },
      }),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          currency: 'USD',
          subtotalMinor: 6000,
          taxMinor: 0,
          totalMinor: 6000,
          items: {
            create: [
              {
                productId: 'product-1',
                productName: 'Travel Bag',
                productSku: 'BAG-1',
                productImageUrl: '/bag.jpg',
                unitPriceMinor: 3000,
                quantity: 2,
                lineTotalMinor: 6000,
              },
            ],
          },
        }),
      }),
    );
  });
});
