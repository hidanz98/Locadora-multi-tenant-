import request from 'supertest';
import bcrypt from 'bcryptjs';
import app from '../src/app';
import { prisma } from './setup';
import { UserRole, UserStatus } from '@prisma/client';

describe('Appearance Configuration', () => {
  let tenant: any;
  let adminUser: any;
  let adminToken: string;

  beforeEach(async () => {
    // Create test tenant
    tenant = await prisma.tenant.create({
      data: {
        name: 'Test Appearance',
        slug: 'appearance-test',
        isActive: true
      }
    });

    // Create admin user
    const hashedPassword = await bcrypt.hash('admin123', 10);
    adminUser = await prisma.user.create({
      data: {
        email: 'admin@appearance-test.com',
        password: hashedPassword,
        name: 'Admin User',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        tenantId: tenant.id
      }
    });

    // Login to get token
    const loginResponse = await request(app)
      .post('/api/auth/login')
      .set('X-Tenant', 'appearance-test')
      .send({
        email: 'admin@appearance-test.com',
        password: 'admin123'
      })
      .expect(200);

    adminToken = loginResponse.body.data.accessToken;
  });

  describe('GET /config/appearance', () => {
    it('should get default appearance settings when none exist', async () => {
      const response = await request(app)
        .get('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('colors');
      expect(response.body.data.colors).toHaveProperty('primary');
      expect(response.body.data.colors).toHaveProperty('secondary');
      expect(response.body.data.colors).toHaveProperty('background');
      expect(response.body.data.colors).toHaveProperty('text');
      expect(response.body.data).toHaveProperty('layout');
      expect(response.body.data.layout.gridColumns).toBe(3);
    });

    it('should get existing appearance settings', async () => {
      // Create appearance settings
      await prisma.appearanceSettings.create({
        data: {
          tenantId: tenant.id,
          colors: {
            primary: '#FF0000',
            secondary: '#00FF00',
            background: '#0000FF',
            text: '#FFFFFF'
          },
          layout: {
            gridColumns: 4,
            showPromotions: false,
            showTestimonials: true
          },
          banners: [
            {
              title: 'Test Banner',
              subtitle: 'Test subtitle',
              imageUrl: 'https://example.com/banner.jpg',
              ctaText: 'Click here',
              ctaLink: 'https://example.com'
            }
          ]
        }
      });

      const response = await request(app)
        .get('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.colors.primary).toBe('#FF0000');
      expect(response.body.data.layout.gridColumns).toBe(4);
      expect(response.body.data.banners).toHaveLength(1);
      expect(response.body.data.banners[0].title).toBe('Test Banner');
    });

    it('should work without authentication (public access)', async () => {
      const response = await request(app)
        .get('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('PUT /config/appearance', () => {
    const validAppearanceData = {
      colors: {
        primary: '#3B82F6',
        secondary: '#10B981',
        background: '#FFFFFF',
        text: '#1F2937'
      },
      logoUrl: 'https://example.com/logo.png',
      faviconUrl: 'https://example.com/favicon.ico',
      banners: [
        {
          title: 'New Banner',
          subtitle: 'Banner subtitle',
          imageUrl: 'https://example.com/banner.jpg',
          ctaText: 'Learn More',
          ctaLink: 'https://example.com/learn'
        }
      ],
      layout: {
        gridColumns: 4,
        showPromotions: true,
        showTestimonials: false
      },
      customCss: '.custom { color: red; }'
    };

    it('should update appearance settings with authentication', async () => {
      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validAppearanceData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.colors.primary).toBe('#3B82F6');
      expect(response.body.data.layout.gridColumns).toBe(4);
      expect(response.body.data.logoUrl).toBe('https://example.com/logo.png');
      expect(response.body.data.customCss).toBe('.custom { color: red; }');

      // Verify in database
      const settings = await prisma.appearanceSettings.findUnique({
        where: { tenantId: tenant.id }
      });
      expect(settings).toBeTruthy();
      expect((settings!.colors as any).primary).toBe('#3B82F6');
    });

    it('should create new settings if none exist', async () => {
      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validAppearanceData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .send(validAppearanceData)
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TOKEN_REQUIRED');
    });

    it('should require admin role', async () => {
      // Create regular user
      const hashedPassword = await bcrypt.hash('user123', 10);
      const regularUser = await prisma.user.create({
        data: {
          email: 'user@appearance-test.com',
          password: hashedPassword,
          name: 'Regular User',
          role: UserRole.FUNCIONARIO,
          status: UserStatus.ACTIVE,
          tenantId: tenant.id
        }
      });

      // Login as regular user
      const loginResponse = await request(app)
        .post('/api/auth/login')
        .set('X-Tenant', 'appearance-test')
        .send({
          email: 'user@appearance-test.com',
          password: 'user123'
        })
        .expect(200);

      const userToken = loginResponse.body.data.accessToken;

      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${userToken}`)
        .send(validAppearanceData)
        .expect(403);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('INSUFFICIENT_PERMISSIONS');
    });

    it('should validate color format', async () => {
      const invalidData = {
        ...validAppearanceData,
        colors: {
          primary: 'invalid-color',
          secondary: '#10B981',
          background: '#FFFFFF',
          text: '#1F2937'
        }
      };

      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });

    it('should validate banner URLs', async () => {
      const invalidData = {
        ...validAppearanceData,
        banners: [
          {
            title: 'Test Banner',
            imageUrl: 'invalid-url',
            ctaLink: 'also-invalid'
          }
        ]
      };

      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });

    it('should limit banner count', async () => {
      const invalidData = {
        ...validAppearanceData,
        banners: Array(6).fill({
          title: 'Test Banner',
          imageUrl: 'https://example.com/banner.jpg'
        })
      };

      const response = await request(app)
        .put('/config/appearance')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(invalidData)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('POST /config/appearance/reset', () => {
    it('should reset appearance settings to default', async () => {
      // Create custom settings first
      await prisma.appearanceSettings.create({
        data: {
          tenantId: tenant.id,
          colors: {
            primary: '#FF0000',
            secondary: '#00FF00',
            background: '#0000FF',
            text: '#FFFFFF'
          },
          layout: {
            gridColumns: 6,
            showPromotions: false,
            showTestimonials: false
          }
        }
      });

      const response = await request(app)
        .post('/config/appearance/reset')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.colors.primary).toBe('#3B82F6');
      expect(response.body.data.layout.gridColumns).toBe(3);
      expect(response.body.data.layout.showPromotions).toBe(true);
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .post('/config/appearance/reset')
        .set('X-Tenant', 'appearance-test')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TOKEN_REQUIRED');
    });
  });

  describe('GET /config/appearance/templates', () => {
    it('should get available templates', async () => {
      const response = await request(app)
        .get('/config/appearance/templates')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeInstanceOf(Array);
      expect(response.body.data.length).toBeGreaterThan(0);
      
      const template = response.body.data[0];
      expect(template).toHaveProperty('id');
      expect(template).toHaveProperty('name');
      expect(template).toHaveProperty('description');
      expect(template).toHaveProperty('colors');
      expect(template).toHaveProperty('layout');
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .get('/config/appearance/templates')
        .set('X-Tenant', 'appearance-test')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TOKEN_REQUIRED');
    });
  });

  describe('POST /config/appearance/templates/:templateId/apply', () => {
    it('should apply template', async () => {
      const response = await request(app)
        .post('/config/appearance/templates/dark/apply')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.colors.primary).toBe('#F59E0B');
      expect(response.body.data.colors.background).toBe('#1F2937');
      expect(response.body.message).toContain('dark');

      // Verify in database
      const settings = await prisma.appearanceSettings.findUnique({
        where: { tenantId: tenant.id }
      });
      expect(settings).toBeTruthy();
      expect((settings!.colors as any).primary).toBe('#F59E0B');
    });

    it('should return 404 for invalid template', async () => {
      const response = await request(app)
        .post('/config/appearance/templates/invalid/apply')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(404);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TEMPLATE_NOT_FOUND');
    });

    it('should require authentication', async () => {
      const response = await request(app)
        .post('/config/appearance/templates/modern/apply')
        .set('X-Tenant', 'appearance-test')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.code).toBe('TOKEN_REQUIRED');
    });
  });

  describe('POST /config/appearance/preview', () => {
    it('should generate preview without saving', async () => {
      const previewData = {
        colors: {
          primary: '#FF0000',
          secondary: '#00FF00',
          background: '#0000FF',
          text: '#FFFFFF'
        },
        layout: {
          gridColumns: 5,
          showPromotions: false,
          showTestimonials: false
        }
      };

      const response = await request(app)
        .post('/config/appearance/preview')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(previewData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.colors.primary).toBe('#FF0000');
      expect(response.body.data.layout.gridColumns).toBe(5);
      expect(response.body.data.isPreview).toBe(true);
      expect(response.body.data.previewedAt).toBeDefined();

      // Verify nothing was saved to database
      const settings = await prisma.appearanceSettings.findUnique({
        where: { tenantId: tenant.id }
      });
      expect(settings).toBeFalsy();
    });

    it('should use defaults for missing data', async () => {
      const response = await request(app)
        .post('/config/appearance/preview')
        .set('X-Tenant', 'appearance-test')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({})
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.colors.primary).toBe('#3B82F6');
      expect(response.body.data.layout.gridColumns).toBe(3);
      expect(response.body.data.isPreview).toBe(true);
    });
  });
});
