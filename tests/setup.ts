import { PrismaClient } from '@prisma/client';
import { execSync } from 'child_process';
import { randomBytes } from 'crypto';

// Generate a unique database URL for testing
const generateDatabaseUrl = () => {
  const testId = randomBytes(8).toString('hex');
  return `postgresql://username:password@localhost:5432/locadora_test_${testId}`;
};

// Set up test database URL
process.env.DATABASE_URL = generateDatabaseUrl();
process.env.JWT_SECRET = 'test-jwt-secret-key';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-secret-key';
process.env.NODE_ENV = 'test';

const prisma = new PrismaClient();

beforeAll(async () => {
  // Run migrations
  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL }
  });

  // Connect to database
  await prisma.$connect();
});

afterAll(async () => {
  // Clean up database
  await prisma.$disconnect();
});

beforeEach(async () => {
  // Clean all tables before each test
  const tables = [
    'audits',
    'feature_flags',
    'features',
    'payments',
    'invoices',
    'documents',
    'contracts',
    'maintenances',
    'order_items',
    'orders',
    'items',
    'product_variants',
    'products',
    'categories',
    'customers',
    'users',
    'tenants',
    'roles'
  ];

  for (const table of tables) {
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${table}" CASCADE`);
  }
});

export { prisma };
