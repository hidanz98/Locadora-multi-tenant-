import { PrismaClient, UserRole, ItemStatus, UserStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Environment variables for override
const SEED_MASTER_EMAIL = process.env.SEED_MASTER_EMAIL || 'otavioalmeida137@gmail.com';
const SEED_MASTER_PASSWORD = process.env.SEED_MASTER_PASSWORD || 'Tavinho55@';
const SEED_TENANT_ADMIN_EMAIL = process.env.SEED_TENANT_ADMIN_EMAIL || 'cabecadeefeito@gmail.com';
const SEED_TENANT_ADMIN_PASSWORD = process.env.SEED_TENANT_ADMIN_PASSWORD || 'cabeça123456';

// Utility function to normalize email (remove accents)
function normalizeEmail(email: string): string {
  return email
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // Remove diacritics
}

async function main() {
  console.log('🌱 Starting database seeding...');

  // 1) Create MASTER user (no tenant)
  const masterPasswordHash = await bcrypt.hash(SEED_MASTER_PASSWORD, 12);
  
  const masterUser = await prisma.user.upsert({
    where: { email: SEED_MASTER_EMAIL },
    update: {
      password: masterPasswordHash,
      name: 'Master User',
      role: UserRole.MASTER,
      status: UserStatus.ACTIVE,
      twoFactorEnabled: false
    },
    create: {
      email: SEED_MASTER_EMAIL,
      password: masterPasswordHash,
      name: 'Master User',
      role: UserRole.MASTER,
      status: UserStatus.ACTIVE,
      twoFactorEnabled: false,
      emailVerified: true
    }
  });

  console.log('✅ Master user created/updated:', { id: masterUser.id, email: masterUser.email });

  // 2) Create Tenant (Locadora Cabeça de Efeito)
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'cabecadeefeito' },
    update: {
      name: 'Locadora Cabeça de Efeito',
      isActive: true
    },
    create: {
      name: 'Locadora Cabeça de Efeito',
      slug: 'cabecadeefeito',
      domain: 'cabecadeefeito.locadora.app',
      isActive: true,
      settings: {
        currency: 'BRL',
        timezone: 'America/Sao_Paulo',
        features: {
          twoFactorAuth: true,
          maintenance: true,
          contracts: true,
          storefront: true,
          coupons: true
        }
      }
    }
  });

  console.log('✅ Tenant created/updated:', { id: tenant.id, name: tenant.name, slug: tenant.slug });

  // 3) Create Admin user for tenant
  const normalizedAdminEmail = normalizeEmail(SEED_TENANT_ADMIN_EMAIL);
  const adminPasswordHash = await bcrypt.hash(SEED_TENANT_ADMIN_PASSWORD, 12);
  
  const adminUser = await prisma.user.upsert({
    where: { email: normalizedAdminEmail },
    update: {
      password: adminPasswordHash,
      name: 'Administrador da Locadora',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      tenantId: tenant.id
    },
    create: {
      email: normalizedAdminEmail,
      password: adminPasswordHash,
      name: 'Administrador da Locadora',
      phone: '+55 11 98765-4321',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      tenantId: tenant.id,
      emailVerified: true,
      twoFactorEnabled: false
    }
  });

  console.log('✅ Admin user created/updated:', { id: adminUser.id, email: adminUser.email, tenant: tenant.slug });

  // 4) Create appearance settings for tenant
  await prisma.appearanceSettings.upsert({
    where: { tenantId: tenant.id },
    update: {
      colors: {
        primary: '#111827',
        secondary: '#0EA5E9',
        background: '#FFFFFF',
        text: '#111827'
      },
      logoUrl: 'https://via.placeholder.com/200x80/111827/FFFFFF?text=Cabeça+de+Efeito',
      faviconUrl: 'https://via.placeholder.com/32x32/111827/FFFFFF?text=CE',
      banners: [
        {
          title: 'Alugue Equipamentos de Qualidade',
          subtitle: 'Os melhores equipamentos com preços imbatíveis',
          imageUrl: 'https://via.placeholder.com/1200x400/111827/FFFFFF?text=Banner+Principal',
          ctaText: 'Ver Catálogo',
          ctaLink: '/storefront/products'
        },
        {
          title: 'Promoção Especial',
          subtitle: 'Desconto de 15% em locações de fim de semana',
          imageUrl: 'https://via.placeholder.com/1200x400/0EA5E9/FFFFFF?text=Promoção+Weekend',
          ctaText: 'Aproveitar Oferta',
          ctaLink: '/storefront/products?coupon=WEEKEND15'
        }
      ],
      layout: {
        gridColumns: 3,
        showPromotions: true,
        showTestimonials: true
      },
      customCss: ''
    },
    create: {
      tenantId: tenant.id,
      colors: {
        primary: '#111827',
        secondary: '#0EA5E9',
        background: '#FFFFFF',
        text: '#111827'
      },
      logoUrl: 'https://via.placeholder.com/200x80/111827/FFFFFF?text=Cabeça+de+Efeito',
      faviconUrl: 'https://via.placeholder.com/32x32/111827/FFFFFF?text=CE',
      banners: [
        {
          title: 'Alugue Equipamentos de Qualidade',
          subtitle: 'Os melhores equipamentos com preços imbatíveis',
          imageUrl: 'https://via.placeholder.com/1200x400/111827/FFFFFF?text=Banner+Principal',
          ctaText: 'Ver Catálogo',
          ctaLink: '/storefront/products'
        },
        {
          title: 'Promoção Especial',
          subtitle: 'Desconto de 15% em locações de fim de semana',
          imageUrl: 'https://via.placeholder.com/1200x400/0EA5E9/FFFFFF?text=Promoção+Weekend',
          ctaText: 'Aproveitar Oferta',
          ctaLink: '/storefront/products?coupon=WEEKEND15'
        }
      ],
      layout: {
        gridColumns: 3,
        showPromotions: true,
        showTestimonials: true
      },
      customCss: ''
    }
  });

  console.log('✅ Appearance settings created/updated for tenant:', tenant.slug);

  // 5) Create basic catalog (if it doesn't exist)
  
  // Create categories
  const categories = [
    { name: 'Ferramentas Elétricas', description: 'Furadeiras, serras, lixadeiras e mais' },
    { name: 'Jardinagem', description: 'Cortadores de grama, motosserras, podadores' },
    { name: 'Construção', description: 'Betoneiras, compressores, andaimes' },
    { name: 'Limpeza', description: 'Lavadoras de alta pressão, aspiradores' },
    { name: 'Eventos', description: 'Tendas, mesas, cadeiras, som' }
  ];

  const createdCategories = [];
  for (const categoryData of categories) {
    const category = await prisma.category.upsert({
      where: { 
        name_tenantId: { 
          name: categoryData.name, 
          tenantId: tenant.id 
        } 
      },
      update: {},
      create: {
        ...categoryData,
        tenantId: tenant.id,
        isActive: true
      }
    });
    createdCategories.push(category);
  }

  console.log('✅ Categories created/updated:', createdCategories.length);

  // Create products with items
  const products = [
    {
      name: 'Furadeira de Impacto Profissional',
      description: 'Furadeira de impacto 850W com maleta e kit de brocas',
      sku: 'FUR-001',
      dailyRate: 35.00,
      categoryIndex: 0,
      requiresDeposit: true,
      depositAmount: 200.00,
      images: ['https://via.placeholder.com/400x300/111827/FFFFFF?text=Furadeira+Profissional'],
      specifications: { potencia: '850W', voltagem: '220V', peso: '2.5kg', marca: 'Bosch Professional' },
      itemsCount: 3
    },
    {
      name: 'Serra Circular 7 1/4"',
      description: 'Serra circular profissional com guia laser e disco diamantado',
      sku: 'FUR-002',
      dailyRate: 45.00,
      categoryIndex: 0,
      requiresDeposit: true,
      depositAmount: 250.00,
      images: ['https://via.placeholder.com/400x300/111827/FFFFFF?text=Serra+Circular'],
      specifications: { disco: '7 1/4"', potencia: '1600W', profundidade: '67mm', guia_laser: 'Sim' },
      itemsCount: 2
    },
    {
      name: 'Cortador de Grama Elétrico',
      description: 'Cortador de grama 1400W com cesto coletor de 40L',
      sku: 'JAR-001',
      dailyRate: 55.00,
      categoryIndex: 1,
      requiresDeposit: true,
      depositAmount: 300.00,
      images: ['https://via.placeholder.com/400x300/0EA5E9/FFFFFF?text=Cortador+Grama'],
      specifications: { potencia: '1400W', largura_corte: '35cm', cesto: '40L', altura_ajustavel: '5 níveis' },
      itemsCount: 2
    },
    {
      name: 'Motosserra 16"',
      description: 'Motosserra profissional 16" para poda e corte de árvores',
      sku: 'JAR-002',
      dailyRate: 75.00,
      categoryIndex: 1,
      requiresDeposit: true,
      depositAmount: 450.00,
      images: ['https://via.placeholder.com/400x300/0EA5E9/FFFFFF?text=Motosserra+16'],
      specifications: { barra: '16"', cilindrada: '50cc', potencia: '3.2HP', combustivel: 'Gasolina + óleo 2T' },
      itemsCount: 2
    },
    {
      name: 'Betoneira 150L',
      description: 'Betoneira elétrica 150L com motor monofásico',
      sku: 'CON-001',
      dailyRate: 65.00,
      categoryIndex: 2,
      requiresDeposit: true,
      depositAmount: 400.00,
      images: ['https://via.placeholder.com/400x300/111827/FFFFFF?text=Betoneira+150L'],
      specifications: { capacidade: '150L', motor: '1.5HP monofásico', rotacao: '28 rpm', peso: '95kg' },
      itemsCount: 3
    },
    {
      name: 'Lavadora de Alta Pressão',
      description: 'Lavadora de alta pressão 1800W com mangueira de 10m',
      sku: 'LIM-001',
      dailyRate: 40.00,
      categoryIndex: 3,
      requiresDeposit: true,
      depositAmount: 220.00,
      images: ['https://via.placeholder.com/400x300/0EA5E9/FFFFFF?text=Lavadora+Pressão'],
      specifications: { potencia: '1800W', pressao: '130 bar', vazao: '420 L/h', mangueira: '10m' },
      itemsCount: 3
    }
  ];

  const createdProducts = [];
  for (const productData of products) {
    const { categoryIndex, itemsCount, ...data } = productData;
    
    const product = await prisma.product.upsert({
      where: { 
        sku_tenantId: { 
          sku: productData.sku, 
          tenantId: tenant.id 
        } 
      },
      update: {},
      create: {
        ...data,
        categoryId: createdCategories[categoryIndex].id,
        tenantId: tenant.id,
        isActive: true
      }
    });

    // Create items for each product
    for (let i = 1; i <= itemsCount; i++) {
      await prisma.item.upsert({
        where: { 
          serialNumber: `${product.sku}-${String(i).padStart(3, '0')}` 
        },
        update: {},
        create: {
          serialNumber: `${product.sku}-${String(i).padStart(3, '0')}`,
          status: ItemStatus.AVAILABLE,
          condition: i === 1 ? 'Excellent' : i === 2 ? 'Good' : 'Fair',
          purchasePrice: parseFloat(data.dailyRate.toString()) * 20, // Estimate purchase price
          productId: product.id
        }
      });
    }

    createdProducts.push(product);
  }

  console.log('✅ Products created/updated:', createdProducts.length);
  console.log('✅ Items created for all products');

  // Create sample coupons
  const coupons = [
    {
      code: 'WELCOME10',
      name: 'Desconto de Boas-Vindas',
      description: 'Desconto de 10% para novos clientes',
      type: 'PERCENTAGE',
      value: 10,
      minAmount: 50,
      maxDiscount: 50,
      usageLimit: 100,
      validFrom: new Date(),
      validTo: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) // 90 days
    },
    {
      code: 'WEEKEND15',
      name: 'Desconto Final de Semana',
      description: '15% de desconto para locações de fim de semana',
      type: 'PERCENTAGE',
      value: 15,
      minAmount: 75,
      maxDiscount: 100,
      usageLimit: null, // Unlimited
      validFrom: new Date(),
      validTo: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) // 1 year
    },
    {
      code: 'SAVE25',
      name: 'Desconto R$ 25',
      description: 'R$ 25 de desconto em pedidos acima de R$ 150',
      type: 'FIXED_AMOUNT',
      value: 25,
      minAmount: 150,
      usageLimit: 50,
      validFrom: new Date(),
      validTo: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) // 60 days
    }
  ];

  for (const couponData of coupons) {
    await prisma.coupon.upsert({
      where: { code: couponData.code },
      update: {},
      create: {
        ...couponData,
        tenantId: tenant.id,
        isActive: true
      }
    });
  }

  console.log('✅ Sample coupons created/updated:', coupons.length);

  // Create sample customer
  await prisma.customer.upsert({
    where: { 
      document_tenantId: { 
        document: '12345678901', 
        tenantId: tenant.id 
      } 
    },
    update: {},
    create: {
      name: 'Cliente Exemplo',
      email: 'cliente@exemplo.com',
      phone: '+55 11 99999-8888',
      document: '12345678901',
      address: {
        street: 'Rua das Flores',
        number: '123',
        complement: 'Apt 45',
        neighborhood: 'Centro',
        city: 'São Paulo',
        state: 'SP',
        zipCode: '01234-567',
        country: 'Brasil'
      },
      tenantId: tenant.id,
      isActive: true
    }
  });

  console.log('✅ Sample customer created/updated');

  // Create scheduled maintenance for testing
  const firstProduct = createdProducts[0];
  const firstItem = await prisma.item.findFirst({
    where: { productId: firstProduct.id }
  });

  if (firstItem) {
    await prisma.maintenance.upsert({
      where: { 
        id: 'maintenance-seed-001' 
      },
      update: {},
      create: {
        id: 'maintenance-seed-001',
        title: 'Manutenção Preventiva - Furadeira',
        description: 'Troca de escovas e limpeza geral',
        scheduledAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
        cost: 45.00,
        notes: 'Manutenção preventiva programada',
        status: 'SCHEDULED',
        productId: firstProduct.id,
        itemId: firstItem.id,
        userId: adminUser.id,
        tenantId: tenant.id
      }
    });

    console.log('✅ Sample maintenance scheduled');
  }

  console.log('\n🎉 Database seeding completed successfully!');
  console.log('\n📋 Summary:');
  console.log(`- Master User: ${masterUser.email} (ID: ${masterUser.id})`);
  console.log(`- Tenant: ${tenant.name} (${tenant.slug}) (ID: ${tenant.id})`);
  console.log(`- Admin User: ${adminUser.email} (ID: ${adminUser.id})`);
  console.log(`- Products: ${createdProducts.length} with multiple items each`);
  console.log(`- Categories: ${createdCategories.length}`);
  console.log(`- Coupons: ${coupons.length} sample coupons`);
  console.log(`- Appearance settings configured for ${tenant.slug}`);
  console.log('\n🎫 Available coupons:');
  console.log('- WELCOME10 (10% off, min R$ 50)');
  console.log('- WEEKEND15 (15% off, min R$ 75)');
  console.log('- SAVE25 (R$ 25 off, min R$ 150)');
  console.log('\n🔐 Login credentials:');
  console.log(`- Master: ${masterUser.email}`);
  console.log(`- Admin: ${adminUser.email} (tenant: ${tenant.slug})`);
  console.log('\n⚠️  Passwords are securely hashed and not displayed for security reasons.');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });