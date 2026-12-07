import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProductsService } from './products.service.js';

describe('ProductsService', () => {
  let productsService: ProductsService;
  const findMany = vi.fn();

  beforeEach(async () => {
    findMany.mockReset();
    const app: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: PrismaService,
          useValue: { product: { findMany } },
        },
      ],
    }).compile();

    productsService = app.get(ProductsService);
  });

  it('returns only active products in storefront order', async () => {
    findMany.mockResolvedValue([]);

    await productsService.findActive();

    expect(findMany).toHaveBeenCalledWith({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  });
});
