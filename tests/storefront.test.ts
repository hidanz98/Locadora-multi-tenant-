import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { prisma } from './setup';
import { UserRole, UserStatus, ItemStatus } from '@prisma/client';

describe('Storefront', () => {
  let tenant: any;
  let category: any;
  let product: any;
  let items: any[];

  beforeEach(async () => {
    // Create test tenant
    tenant = await prisma.tenant.create({
      data: {
        name: 'Test Storefront',
        slug: 'storefront-test',
        isActive: true
      }
    });

    // Create test category
    category = await prisma.category.create({
      data: {
        name: 'Test Category',
        description: 'Test category for storefront',
        tenantId: tenant.id
      }
    });

    // Create test product
    product = await prisma.product.create({
      data: {
        name: 'Test Product',
        description: 'Test product for storefront',
        sku: 'TEST-001',
        dailyRate: 50.00,
        requiresDeposit: true,
        depositAmount: 100.00,
        images: ['https://example.com/image1.jpg'],
        specifications: {
          weight: '2kg',
          power: '1000W'
        },
        categoryId: category.id,
        tenantId: tenant.id
      }
    });

    // Create test items
    items = await Promise.all([
      prisma.item.create({
        data: {
          serialNumber: 'TEST-001-001',
          status: ItemStatus.AVAILABLE,
          condition: 'Excellent',
          productId: product.id
        }
      }),
      prisma.item.create({
        data: {
          serialNumber: 'TEST-001-002',
          status: ItemStatus.AVAILABLE,
          condition: 'Good',
          productId: product.id
        }
      })
    ]);

    // Create coupon
    await prisma.coupon.create({
      data: {
        code: 'TEST10',
        name: 'Test Coupon',
        description: 'Test coupon for storefront',
        type: 'PERCENTAGE',
        value: 10,
        minAmount: 30,
        validFrom: new Date(Date.now() - 24 * 60 * 60 * 1000),
        validTo: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        tenantId: tenant.id
      }
    });
  });

  describe('GET /storefront/products', () => {
    it('should list products for storefront', async () => {
      const response = await request(app)
        .get('/storefront/products')
        .set('X-Tenant', 'storefront-test')
        .query({ page: 1, size: 10 })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].name).toBe('Test Product');
      expect(response.body.data[0].availableItems).toBe(2);
      expect(response.body.data[0]).toHaveProperty('category');
      expect(response.body.data[0]).toHaveProperty('images');
    });

    it('should filter products by category', async () => {
      const response = await request(app)
        .get('/storefront/products')
        .set('X-Tenant', 'storefront-test')
        .query({ category: 'Test Category' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].category.name).toBe('Test Category');
    });

    it('should search products by query', async () => {
      const response = await request(app)
        .get('/storefront/products')
        .set('X-Tenant', 'storefront-test')
        .query({ query: 'Test Product' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].name).toBe('Test Product');
    });

    it('should check availability for date range', async () => {
      const startDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const endDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

      const response = await request(app)
        .get('/storefront/products')
        .set('X-Tenant', 'storefront-test')
        .query({ 
          availableFrom: startDate,
          availableTo: endDate
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].isAvailable).toBe(true);
      expect(response.body.data[0].availableQuantity).toBe(2);
    });

    it('should require tenant header', async () => {
      const response = await request(app)
        .get('/storefront/products')
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TENANT_REQUIRED');
    });
  });

  describe('GET /storefront/products/:id', () => {
    it('should get product details', async () => {
      const response = await request(app)
        .get(`/storefront/products/${product.id}`)
        .set('X-Tenant', 'storefront-test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Test Product');
      expect(response.body.data.specifications).toBeDefined();
      expect(response.body.data.availableItems).toHaveLength(2);
      expect(response.body.data.category).toBeDefined();
    });

    it('should return 404 for non-existent product', async () => {
      const response = await request(app)
        .get('/storefront/products/non-existent-id')
        .set('X-Tenant', 'storefront-test')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PRODUCT_NOT_FOUND');
    });
  });

  describe('POST /storefront/cart/price', () => {
    it('should calculate cart price', async () => {
      const cartData = {
        items: [
          {
            productId: product.id,
            quantity: 1,
            startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString()
          }
        ]
      };

      const response = await request(app)
        .post('/storefront/cart/price')
        .set('X-Tenant', 'storefront-test')
        .send(cartData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('items');
      expect(response.body.data).toHaveProperty('subtotal');
      expect(response.body.data).toHaveProperty('total');
      expect(response.body.data).toHaveProperty('totalDeposit');
      expect(response.body.data.items).toHaveLength(1);
      expect(response.body.data.items[0].days).toBe(3);
      expect(response.body.data.totalDeposit).toBe(100); // Deposit amount
    });

    it('should apply coupon discount', async () => {
      const cartData = {
        items: [
          {
            productId: product.id,
            quantity: 1,
            startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString()
          }
        ],
        couponCode: 'TEST10'
      };

      const response = await request(app)
        .post('/storefront/cart/price')
        .set('X-Tenant', 'storefront-test')
        .send(cartData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.discount).toBeGreaterThan(0);
      expect(response.body.data.coupon).toBeDefined();
      expect(response.body.data.coupon.code).toBe('TEST10');
      expect(response.body.data.total).toBeLessThan(response.body.data.subtotal);
    });

    it('should validate product availability', async () => {
      // Make all items unavailable
      await prisma.item.updateMany({
        where: { productId: product.id },
        data: { status: ItemStatus.RENTED }
      });

      const cartData = {
        items: [
          {
            productId: product.id,
            quantity: 1,
            startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString()
          }
        ]
      };

      const response = await request(app)
        .post('/storefront/cart/price')
        .set('X-Tenant', 'storefront-test')
        .send(cartData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('PRODUCT_NOT_AVAILABLE');
    });
  });

  describe('POST /storefront/checkout', () => {
    const checkoutData = {
      customer: {
        name: 'João Silva',
        email: 'joao@test.com',
        phone: '+55 11 99999-9999',
        document: '12345678901',
        address: {
          street: 'Rua Test',
          number: '123',
          neighborhood: 'Centro',
          city: 'São Paulo',
          state: 'SP',
          zipCode: '01234-567'
        }
      },
      items: [
        {
          productId: '',
          quantity: 1,
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString()
        }
      ],
      notes: 'Test checkout'
    };

    it('should create order from checkout', async () => {
      const response = await request(app)
        .post('/storefront/checkout')
        .set('X-Tenant', 'storefront-test')
        .send({
          ...checkoutData,
          items: [
            {
              ...checkoutData.items[0],
              productId: product.id
            }
          ]
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('orderId');
      expect(response.body.data).toHaveProperty('orderNumber');
      expect(response.body.data.customer.name).toBe('João Silva');
      expect(response.body.data.items).toBe(1);
      expect(response.body.data.status).toBe('DRAFT');

      // Verify order was created in database
      const order = await prisma.order.findUnique({
        where: { id: response.body.data.orderId }
      });
      expect(order).toBeTruthy();
      expect(order!.status).toBe('DRAFT');
    });

    it('should create or update customer', async () => {
      // First checkout
      const response1 = await request(app)
        .post('/storefront/checkout')
        .set('X-Tenant', 'storefront-test')
        .send({
          ...checkoutData,
          items: [
            {
              ...checkoutData.items[0],
              productId: product.id
            }
          ]
        })
        .expect(201);

      const customerId1 = response1.body.data.customer.id;

      // Second checkout with same document but different data
      const response2 = await request(app)
        .post('/storefront/checkout')
        .set('X-Tenant', 'storefront-test')
        .send({
          ...checkoutData,
          customer: {
            ...checkoutData.customer,
            name: 'João Silva Updated'
          },
          items: [
            {
              ...checkoutData.items[0],
              productId: product.id,
              startDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
              endDate: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString()
            }
          ]
        })
        .expect(201);

      const customerId2 = response2.body.data.customer.id;

      // Should be the same customer
      expect(customerId1).toBe(customerId2);

      // Verify customer was updated
      const customer = await prisma.customer.findUnique({
        where: { id: customerId1 }
      });
      expect(customer!.name).toBe('João Silva Updated');
    });

    it('should apply coupon during checkout', async () => {
      const response = await request(app)
        .post('/storefront/checkout')
        .set('X-Tenant', 'storefront-test')
        .send({
          ...checkoutData,
          items: [
            {
              ...checkoutData.items[0],
              productId: product.id
            }
          ],
          couponCode: 'TEST10'
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.discount).toBeGreaterThan(0);
      expect(response.body.data.total).toBeLessThan(150); // Should be discounted
    });

    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/storefront/checkout')
        .set('X-Tenant', 'storefront-test')
        .send({
          customer: {
            name: 'Test'
            // Missing required fields
          },
          items: []
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });
  });
});
