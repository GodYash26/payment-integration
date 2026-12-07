import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is missing');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const products = [
  {
    sku: 'TL-BAG-001',
    slug: 'travel-backpack',
    name: 'Travel Backpack',
    description:
      'A versatile backpack designed for everyday travel and adventures.',
    category: 'Travel Bags',
    priceMinor: 4999,
    currency: 'USD',
    imageUrl: null,
    imageAlt: 'Travel backpack',
    sortOrder: 1,
  },
  {
    sku: 'TL-CUBE-001',
    slug: 'packing-cubes',
    name: 'Packing Cubes',
    description: 'Keep your luggage organized with lightweight packing cubes.',
    category: 'Travel Accessories',
    priceMinor: 1999,
    currency: 'USD',
    imageUrl: null,
    imageAlt: 'Travel packing cubes',
    sortOrder: 2,
  },
  {
    sku: 'TL-ADPT-001',
    slug: 'travel-adapter',
    name: 'Travel Adapter',
    description:
      'A universal travel adapter for compatible international sockets.',
    category: 'Electronics',
    priceMinor: 2499,
    currency: 'USD',
    imageUrl: null,
    imageAlt: 'Universal travel adapter',
    sortOrder: 3,
  },
  {
    sku: 'TL-BOTT-001',
    slug: 'water-bottle',
    name: 'Reusable Water Bottle',
    description: 'A reusable stainless steel bottle for everyday travel.',
    category: 'Travel Accessories',
    priceMinor: 1499,
    currency: 'USD',
    imageUrl: null,
    imageAlt: 'Reusable stainless steel bottle',
    sortOrder: 4,
  },
];

async function main() {
  for (const product of products) {
    await prisma.product.upsert({
      where: { slug: product.slug },
      update: product,
      create: product,
    });
  }

  console.log(`Successfully seeded ${products.length} products`);
}

main()
  .catch((error: unknown) => {
    console.error('Product seeding failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
