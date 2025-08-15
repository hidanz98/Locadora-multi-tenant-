import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { prisma } from './setup';
import { UserRole, UserStatus, ItemStatus } from '@prisma/client';

describe('Orders', () => {
  let tenant: any;
  let adminUser: any;
  let accessToken: string;
  let category: any;
  let product: any;
  let customer: any;
  let items: any[];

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

    // Create test product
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

    // Create test items
    items = await Promise.all([
      prisma.item.create({
        data: {
          serialNumber: 'TEST-001-001',
          status: ItemStatus.AVAILABLE,
          productId: product.id
        }
      }),
      prisma.item.create({
        data: {
          serialNumber: 'TEST-001-002',
          status: ItemStatus.AVAILABLE,
          productId: product.id
        }
      })
    ]);

    // Create test customer
    customer = await prisma.customer.create({
      data: {
        name: 'Test Customer',
        email: 'customer@example.com',
        phone: '+55 11 99999-9999',
        document: '12345678901',
        tenantId: tenant.id
      }
    });
  });

  describe('GET /api/orders', () => {
    beforeEach(async () => {
      // Create test orders
      for (let i = 1; i <= 3; i++) {
        const order = await prisma.order.create({
          data: {
            orderNumber: `ORD-00${i}`,
            status: 'DRAFT',
            startDate: new Date(Date.now() + i * 24 * 60 * 60 * 1000),
            endDate: new Date(Date.now() + (i + 2) * 24 * 60 * 60 * 1000),
            totalAmount: 100.00 * i,
            customerId: customer.id,
            userId: adminUser.id,
            tenantId: tenant.id
          }
        });

        await prisma.orderItem.create({
          data: {
            orderId: order.id,
            productId: product.id,
            quantity: 1,
            dailyRate: 25.00,
            totalAmount: 75.00
          }
        });
      }
    });

    it('should list orders with pagination', async () => {
      const response = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .query({ page: 1, limit: 10 })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(response.body.pagination.total).toBe(3);
      expect(response.body.data[0]).toHaveProperty('orderNumber');
      expect(response.body.data[0]).toHaveProperty('customer');
      expect(response.body.data[0]).toHaveProperty('orderItems');
    });

    it('should filter orders by status', async () => {
      const response = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .query({ status: 'DRAFT' })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(3);
      expect(response.body.data.every((order: any) => order.status === 'DRAFT')).toBe(true);
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .get('/api/orders')
        .set('X-Tenant', 'test')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TOKEN_REQUIRED');
    });
  });

  describe('POST /api/orders', () => {
    const orderData = {
      startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
      items: [
        {
          productId: '',
          quantity: 1,
          notes: 'Test item'
        }
      ],
      discount: 0,
      notes: 'Test order'
    };

    it('should create a new order', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          ...orderData,
          customerId: customer.id,
          items: [
            {
              ...orderData.items[0],
              productId: product.id
            }
          ]
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('orderNumber');
      expect(response.body.data.customerId).toBe(customer.id);
      expect(response.body.data.orderItems).toHaveLength(1);
      expect(response.body.data.status).toBe('DRAFT');
    });

    it('should validate required fields', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          customerId: customer.id
          // Missing required fields
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });

    it('should validate date range', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          ...orderData,
          customerId: customer.id,
          startDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // End before start
          items: [
            {
              ...orderData.items[0],
              productId: product.id
            }
          ]
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    it('should validate customer exists', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          ...orderData,
          customerId: 'non-existent-id',
          items: [
            {
              ...orderData.items[0],
              productId: product.id
            }
          ]
        })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('CUSTOMER_NOT_FOUND');
    });
  });

  describe('GET /api/orders/:id', () => {
    let order: any;

    beforeEach(async () => {
      order = await prisma.order.create({
        data: {
          orderNumber: 'TEST-001',
          status: 'DRAFT',
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
          endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
          totalAmount: 100.00,
          customerId: customer.id,
          userId: adminUser.id,
          tenantId: tenant.id
        }
      });

      await prisma.orderItem.create({
        data: {
          orderId: order.id,
          productId: product.id,
          itemId: items[0].id,
          quantity: 1,
          dailyRate: 25.00,
          totalAmount: 75.00
        }
      });
    });

    it('should get order by ID', async () => {
      const response = await request(app)
        .get(`/api/orders/${order.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(order.id);
      expect(response.body.data.orderNumber).toBe('TEST-001');
      expect(response.body.data.customer).toBeDefined();
      expect(response.body.data.orderItems).toHaveLength(1);
      expect(response.body.data.orderItems[0].product).toBeDefined();
      expect(response.body.data.orderItems[0].item).toBeDefined();
    });

    it('should return 404 for non-existent order', async () => {
      const response = await request(app)
        .get('/api/orders/non-existent-id')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('ORDER_NOT_FOUND');
    });
  });

  describe('PUT /api/orders/:id', () => {
    let order: any;

    beforeEach(async () => {
      order = await prisma.order.create({
        data: {
          orderNumber: 'TEST-001',
          status: 'DRAFT',
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
          endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
          totalAmount: 100.00,
          customerId: customer.id,
          userId: adminUser.id,
          tenantId: tenant.id
        }
      });
    });

    it('should update order status', async () => {
      const response = await request(app)
        .put(`/api/orders/${order.id}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          status: 'CONFIRMED',
          notes: 'Order confirmed'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('CONFIRMED');
    });

    it('should return 404 for non-existent order', async () => {
      const response = await request(app)
        .put('/api/orders/non-existent-id')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({ status: 'CONFIRMED' })
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('ORDER_NOT_FOUND');
    });
  });

  describe('POST /api/orders/calculate', () => {
    it('should calculate order cost', async () => {
      const response = await request(app)
        .post('/api/orders/calculate')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          items: [
            {
              productId: product.id,
              quantity: 1
            }
          ],
          startDate: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          endDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString(),
          discount: 10
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('items');
      expect(response.body.data).toHaveProperty('subtotal');
      expect(response.body.data).toHaveProperty('total');
      expect(response.body.data).toHaveProperty('days');
      expect(response.body.data.days).toBe(3);
      expect(response.body.data.items).toHaveLength(1);
    });

    it('should validate required fields for calculation', async () => {
      const response = await request(app)
        .post('/api/orders/calculate')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Tenant', 'test')
        .send({
          items: [
            {
              productId: product.id,
              quantity: 1
            }
          ]
          // Missing dates
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });
  });
});
