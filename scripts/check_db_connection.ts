import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';

// Carregar variáveis de ambiente
dotenv.config();

const prisma = new PrismaClient();

async function testDatabaseConnection() {
  console.log('🔍 Testing database connection...\n');
  
  try {
    console.log('📍 Environment variables:');
    console.log(`   DATABASE_URL: ${process.env.DATABASE_URL ? '✅ Found' : '❌ Not found'}`);
    console.log(`   NODE_ENV: ${process.env.NODE_ENV || 'undefined'}`);
    console.log('');

    console.log('🔗 Attempting to connect to PostgreSQL...');
    
    // Testar conexão básica
    await prisma.$connect();
    console.log('✅ Connection established successfully!');
    
    // Executar query de teste
    console.log('\n⏰ Testing query execution...');
    const result = await prisma.$queryRaw`SELECT now() as current_time, version() as pg_version`;
    
    console.log('✅ Query executed successfully!');
    console.log('📊 Database info:');
    console.log(`   Current time: ${(result as any)[0].current_time}`);
    console.log(`   PostgreSQL version: ${(result as any)[0].pg_version}`);
    
    // Testar se as tabelas existem
    console.log('\n🗄️  Checking database schema...');
    try {
      const tableCount = await prisma.$queryRaw`
        SELECT COUNT(*) as table_count 
        FROM information_schema.tables 
        WHERE table_schema = 'public'
      `;
      
      console.log(`✅ Found ${(tableCount as any)[0].table_count} tables in public schema`);
      
      // Listar tabelas
      const tables = await prisma.$queryRaw`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public'
        ORDER BY table_name
      `;
      
      console.log('📋 Tables:');
      (tables as any[]).forEach((table: any) => {
        console.log(`   - ${table.table_name}`);
      });
      
    } catch (schemaError) {
      console.log('⚠️  Schema check failed (tables may not exist yet):', schemaError);
    }
    
    console.log('\n🎉 Database connection test completed successfully!');
    
  } catch (error: any) {
    console.error('❌ Database connection failed!');
    console.error('🔍 Error details:');
    console.error(`   Type: ${error?.constructor?.name || 'Unknown'}`);
    console.error(`   Message: ${error?.message || 'Unknown error'}`);
    
    if (error?.code) {
      console.error(`   Code: ${error.code}`);
    }
    
    if (error?.meta) {
      console.error(`   Meta: ${JSON.stringify(error.meta, null, 2)}`);
    }
    
    console.error('\n🔧 Troubleshooting tips:');
    console.error('   1. Check if PostgreSQL container is running: docker ps');
    console.error('   2. Verify DATABASE_URL format in .env file');
    console.error('   3. Test container connection: docker exec -it pg-locadora psql -U postgres -d locadora');
    console.error('   4. Check if port 5432 is accessible: telnet localhost 5432');
    
    process.exit(1);
    
  } finally {
    console.log('\n🔌 Closing database connection...');
    await prisma.$disconnect();
    console.log('✅ Connection closed.');
  }
}

// Executar teste
testDatabaseConnection()
  .catch((error) => {
    console.error('💥 Unexpected error:', error);
    process.exit(1);
  });
