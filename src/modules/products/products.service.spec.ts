import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProductsService } from './products.service.js';

describe('ProductsService', () => {
  let productsService: ProductsService;
  const findMany = vi.fn();
  const findFirst = vi.fn();

  beforeEach(async () => {
    findMany.mockReset();
    findFirst.mockReset();
    const app: TestingModule = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: PrismaService,
          useValue: { product: { findMany, findFirst } },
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

  it('looks up product details by active slug', async () => {
    findFirst.mockResolvedValue({ id: 'product-1', slug: 'travel-bag' });

    await expect(
      productsService.findActiveBySlug('travel-bag'),
    ).resolves.toEqual({
      id: 'product-1',
      slug: 'travel-bag',
    });
    expect(findFirst).toHaveBeenCalledWith({
      where: { slug: 'travel-bag', isActive: true },
    });
  });

  it('returns not found for missing or inactive products', async () => {
    findFirst.mockResolvedValue(null);

    await expect(
      productsService.findActiveBySlug('inactive-product'),
    ).rejects.toMatchObject({ status: 404 });
  });
});
