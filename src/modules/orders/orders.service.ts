import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service.js';
import { parseCreateOrderDto } from './dto/create-order.dto.js';

const MAX_DATABASE_INT = 2_147_483_647;

function createOrderNumber() {
  const year = new Date().getUTCFullYear();
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12).toUpperCase();
  return `ORD-${year}-${suffix}`;
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async createOrder(input: unknown) {
    const order = parseCreateOrderDto(input);

    return this.prisma.$transaction(async (transaction) => {
      const products = await transaction.product.findMany({
        where: {
          id: { in: order.items.map((item) => item.productId) },
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          sku: true,
          imageUrl: true,
          priceMinor: true,
          currency: true,
        },
      });

      if (products.length !== order.items.length) {
        throw new BadRequestException('One or more products are unavailable.');
      }

      const productsById = new Map(
        products.map((product) => [product.id, product]),
      );
      const currency = products[0].currency;
      if (products.some((product) => product.currency !== currency)) {
        throw new BadRequestException(
          'All products in an order must use the same currency.',
        );
      }

      const orderItems = order.items.map((item) => {
        const product = productsById.get(item.productId);
        if (!product) {
          throw new BadRequestException(
            'One or more products are unavailable.',
          );
        }
        if (
          !Number.isSafeInteger(product.priceMinor) ||
          product.priceMinor < 0 ||
          product.priceMinor > MAX_DATABASE_INT ||
          product.currency.length !== 3
        ) {
          throw new InternalServerErrorException(
            `Product ${product.id} has invalid price data.`,
          );
        }

        const lineTotalMinor = product.priceMinor * item.quantity;
        if (
          !Number.isSafeInteger(lineTotalMinor) ||
          lineTotalMinor > MAX_DATABASE_INT
        ) {
          throw new BadRequestException(
            'Order total exceeds the supported amount.',
          );
        }

        return {
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          productImageUrl: product.imageUrl,
          unitPriceMinor: product.priceMinor,
          quantity: item.quantity,
          lineTotalMinor,
        };
      });

      const subtotalMinor = orderItems.reduce(
        (subtotal, item) => subtotal + item.lineTotalMinor,
        0,
      );
      if (subtotalMinor > MAX_DATABASE_INT) {
        throw new BadRequestException(
          'Order total exceeds the supported amount.',
        );
      }

      const taxMinor = 0;
      const discountMinor = 0;
      const shippingMinor = 0;
      const totalMinor =
        subtotalMinor + taxMinor + shippingMinor - discountMinor;

      return transaction.order.create({
        data: {
          orderNumber: createOrderNumber(),
          customerName: order.customerName,
          customerEmail: order.customerEmail,
          currency,
          subtotalMinor,
          discountMinor,
          taxMinor,
          shippingMinor,
          totalMinor,
          items: { create: orderItems },
        },
        select: {
          id: true,
          orderNumber: true,
          currency: true,
          subtotalMinor: true,
          taxMinor: true,
          totalMinor: true,
          status: true,
        },
      });
    });
  }
}
