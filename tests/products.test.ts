import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { prisma } from './setup';
import { UserRole, UserStatus } from '@prisma/client';

describe('Products', () => {
  let tenant: any;
  let adminUser: any;
  let accessToken: string;
  let category: any;

  beforeEach(async () => {
    // Create test tenant
    tenant = await prisma.tenant.create({
      data: {
        name: 'Test Tenant',
        slug: 'test',
        isActive: true
      }
    });

    // Create admin user
    const hashedPassword = await bcrypt.hash('password123', 10);
    adminUser = await prisma.user.create({
      data: {
        email: 'admin@example.com',
        password: hashedPassword,
        name: 'Admin User',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerified: true,
        tenantId: tenant.id
      }
    });

    // Login to get access token
    const loginResponse = await request(app)
      .post('/api/auth/login')
      .set('X-Tenant', 'test')
      .send({
        email: 'admin@example.com',
        password: 'password123'
      });

    accessToken = loginResponse.body.data.accessToken;

    // Create test category
    category = await prisma.category.create({
      data: {
        name: 'Test Category',
        description: 'Test category description',
        tenantId: tenant.id
      }
    });
  });

  describe('GET /api/products', () => {
    beforeEach(async () => {
      // Create test products
      await prisma.product.createMany({
        data: [
          {
            name: 'Product 1',
            description: 'First test product',
            sku: 'PROD-001',
            dailyRate: 25.00,
            categoryId: category.id,
            tenantId: tenant.id
          },
          {
            name: 'Product 2',
            description: 'Second test product',
            sku: 'PROD-002',
            dailyRate: 35.00,
            categoryId: category.id,
            tenantId: tenant.id
          }
        ]
      });
    });

    it('should list products with pagination', async () => {
      const response = await request(app)
        .get('/api/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .query({ page: 1, limit: 10 })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.pagination.total).toBe(2);
      expect(response.body.data[0]).toHaveProperty('name');
      expect(response.body.data[0]).toHaveProperty('sku');
      expect(response.body.data[0]).toHaveProperty('category');
    });

    it('should filter products by search term', async () => {
      const response = await request(app)
        .get('/api/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .query({ search: 'Product 1' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].name).toBe('Product 1');
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .get('/api/products')
        .set('X-Tenant', 'test')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TOKEN_REQUIRED');
    });
  });

  describe('POST /api/products', () => {
    const productData = {
      name: 'New Product',
      description: 'A new test product',
      sku: 'NEW-001',
      dailyRate: 45.00,
      minRentalDays: 1,
      maxRentalDays: 30,
      requiresDeposit: true,
      depositAmount: 200.00
    };

    it('should create a new product', async () => {
      const response = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          ...productData,
          categoryId: category.id
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe(productData.name);
      expect(response.body.data.sku).toBe(productData.sku);
      expect(response.body.data.category.id).toBe(category.id);
    });

    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          name: 'Invalid Product'
          // Missing required fields
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });

    it('should prevent duplicate SKUs', async () => {
      // Create first product
      await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          ...productData,
          categoryId: category.id
        });

      // Try to create duplicate
      const response = await request(app)
        .post('/api/products')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          ...productData,
          name: 'Different Name',
          categoryId: category.id
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/products/:id', () => {
    let product: any;

    beforeEach(async () => {
      product = await prisma.product.create({
        data: {
          name: 'Test Product',
          description: 'Test product description',
          sku: 'TEST-001',
          dailyRate: 25.00,
          categoryId: category.id,
          tenantId: tenant.id
        }
      });

      // Create some items for the product
      await prisma.item.createMany({
        data: [
          {
            serialNumber: 'TEST-001-001',
            status: 'AVAILABLE',
            productId: product.id
          },
          {
            serialNumber: 'TEST-001-002',
            status: 'AVAILABLE',
            productId: product.id
          }
        ]
      });
    });

    it('should get product by ID', async () => {
      const response = await request(app)
        .get(`/api/products/${product.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(product.id);
      expect(response.body.data.name).toBe('Test Product');
      expect(response.body.data.items).toHaveLength(2);
      expect(response.body.data.category).toBeDefined();
    });

    it('should return 404 for non-existent product', async () => {
      const response = await request(app)
        .get('/api/products/non-existent-id')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
    });
  });

  describe('PUT /api/products/:id', () => {
    let product: any;

    beforeEach(async () => {
      product = await prisma.product.create({
        data: {
          name: 'Test Product',
          description: 'Test product description',
          sku: 'TEST-001',
          dailyRate: 25.00,
          categoryId: category.id,
          tenantId: tenant.id
        }
      });
    });

    it('should update product', async () => {
      const updateData = {
        name: 'Updated Product',
        description: 'Updated description',
        dailyRate: 30.00
      };

      const response = await request(app)
        .put(`/api/products/${product.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe(updateData.name);
      expect(response.body.data.description).toBe(updateData.description);
      expect(parseFloat(response.body.data.dailyRate)).toBe(updateData.dailyRate);
    });

    it('should return 404 for non-existent product', async () => {
      const response = await request(app)
        .put('/api/products/non-existent-id')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({ name: 'Updated Name' })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
    });
  });

  describe('DELETE /api/products/:id', () => {
    let product: any;

    beforeEach(async () => {
      product = await prisma.product.create({
        data: {
          name: 'Test Product',
          description: 'Test product description',
          sku: 'TEST-001',
          dailyRate: 25.00,
          categoryId: category.id,
          tenantId: tenant.id
        }
      });
    });

    it('should delete product', async () => {
      const response = await request(app)
        .delete(`/api/products/${product.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .expect(200);

      expect(response.body.success).toBe(true);

      // Verify product is deleted
      const deletedProduct = await prisma.product.findUnique({
        where: { id: product.id }
      });
      expect(deletedProduct).toBeNull();
    });

    it('should return 404 for non-existent product', async () => {
      const response = await request(app)
        .delete('/api/products/non-existent-id')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
    });
  });
});
