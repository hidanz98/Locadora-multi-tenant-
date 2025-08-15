import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting seed...\n');

  const BCRYPT_ROUNDS = 10;

  try {
    // 1. Criar/verificar usuário MASTER
    console.log('👑 Creating/verifying MASTER user...');
    
    const masterEmail = 'otavioalmeida137@gmail.com';
    const masterPassword = 'Tavinho55@';
    const masterPasswordHash = await bcrypt.hash(masterPassword, BCRYPT_ROUNDS);
    
    // Verificar se usuário MASTER já existe
    let masterUser = await prisma.user.findFirst({
      where: {
        email: masterEmail,
        role: 'MASTER',
        tenantId: null
      }
    });

    if (!masterUser) {
      masterUser = await prisma.user.create({
        data: {
          email: masterEmail,
          passwordHash: masterPasswordHash,
          name: 'Master',
          role: 'MASTER',
          status: 'ACTIVE',
          tenantId: null
        }
      });
    }

    console.log(`✅ MASTER user: ${masterUser.id} (${masterUser.email})`);

    // 2. Criar/verificar tenant BILS
    console.log('\n🏢 Creating/verifying tenant BILS...');
    
    const bilsTenant = await prisma.tenant.upsert({
      where: {
        slug: 'bils'
      },
      update: {
        // Não atualizar se já existir
        name: "Bil's Cinema e Vídeo"
      },
      create: {
        name: "Bil's Cinema e Vídeo",
        slug: 'bils',
        plan: 'PREMIUM',
        status: 'ACTIVE'
      }
    });

    console.log(`✅ BILS tenant: ${bilsTenant.id} (${bilsTenant.slug})`);

    // 3. Criar/verificar admin do tenant BILS
    console.log('\n👨‍💼 Creating/verifying BILS admin...');
    
    const bilsAdminEmail = 'admin@bils.com';
    const bilsAdminPassword = 'Admin@123';
    const bilsAdminPasswordHash = await bcrypt.hash(bilsAdminPassword, BCRYPT_ROUNDS);
    
    const bilsAdmin = await prisma.user.upsert({
      where: {
        tenantId_email: {
          tenantId: bilsTenant.id,
          email: bilsAdminEmail
        }
      },
      update: {
        // Não atualizar dados se já existir
        name: 'Admin Bils'
      },
      create: {
        email: bilsAdminEmail,
        passwordHash: bilsAdminPasswordHash,
        name: 'Admin Bils',
        role: 'LOCADORA_ADMIN',
        status: 'ACTIVE',
        tenantId: bilsTenant.id
      }
    });

    console.log(`✅ BILS admin: ${bilsAdmin.id} (${bilsAdmin.email})`);

    // 4. Resumo final
    console.log('\n🎉 Seed completed successfully!');
    console.log('─'.repeat(50));
    console.log(`👑 MASTER: ${masterUser.email} (ID: ${masterUser.id})`);
    console.log(`🏢 TENANT: ${bilsTenant.name} - ${bilsTenant.slug} (ID: ${bilsTenant.id})`);
    console.log(`👨‍💼 ADMIN: ${bilsAdmin.email} (ID: ${bilsAdmin.id})`);
    console.log('─'.repeat(50));
    console.log('\n💡 Login credentials:');
    console.log(`   MASTER: ${masterEmail} / ${masterPassword}`);
    console.log(`   BILS ADMIN: ${bilsAdminEmail} / ${bilsAdminPassword}`);
    console.log('\n🚀 You can now start the server and test the API!');

  } catch (error) {
    console.error('❌ Seed failed:', error);
    throw error;
  }
}

main()
  .catch((e) => {
    console.error('💥 Unexpected error during seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    console.log('\n🔌 Closing database connection...');
    await prisma.$disconnect();
  });
