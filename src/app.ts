import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import swaggerJsdoc from 'swagger-jsdoc';
import dotenv from 'dotenv';

// Configurações
dotenv.config();

// Middlewares
import { headersMiddleware } from './middlewares/headers';
import { tenantResolver } from './middlewares/tenantResolver';
import { errorHandler } from './middlewares/errorHandler';
import { notFoundHandler } from './middlewares/notFoundHandler';

// Rotas
import authRoutes from './routes/auth';
import tenantRoutes from './routes/tenants';
import userRoutes from './routes/users';
import profileRoutes from './routes/profile';

const app = express();
const PORT = process.env.PORT || 3000;

// Configuração do Swagger
const swaggerOptions = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Locadora API',
      version: '1.0.0',
      description: 'Sistema multi-tenant de locadora com autenticação JWT e RBAC',
    },
    servers: [
      {
        url: `http://localhost:${PORT}`,
        description: 'Servidor de desenvolvimento',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      parameters: {
        XTenant: {
          name: 'X-Tenant',
          in: 'header',
          description: 'Slug do tenant para operações multi-tenant',
          schema: {
            type: 'string',
            example: 'bils',
          },
        },
        XRequestId: {
          name: 'X-Request-Id',
          in: 'header',
          description: 'ID único da requisição para rastreamento',
          schema: {
            type: 'string',
            example: 'req_123456789',
          },
        },
        XActor: {
          name: 'X-Actor',
          in: 'header',
          description: 'Identificação do ator da requisição',
          schema: {
            type: 'string',
            example: 'user_id',
          },
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
  apis: ['./src/routes/*.ts', './src/controllers/*.ts'],
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);

// Middlewares globais
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  credentials: true,
}));
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Middlewares customizados
app.use(headersMiddleware);
// app.use(tenantResolver); // Temporariamente desabilitado devido a problema de conexão Prisma

// Documentação
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// Health check
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'API is healthy',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// Rotas da API
app.use('/auth', authRoutes);
app.use('/tenants', tenantRoutes);
app.use('/users', userRoutes);
app.use('/profile', profileRoutes);

// Handlers de erro
app.use(notFoundHandler);
app.use(errorHandler);

// Iniciar servidor
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('🚀 Server started successfully!');
    console.log('─'.repeat(50));
    console.log(`📡 API: http://localhost:${PORT}`);
    console.log(`📚 Swagger: http://localhost:${PORT}/api-docs`);
    console.log(`🏥 Health: http://localhost:${PORT}/health`);
    console.log('─'.repeat(50));
    console.log('💡 Test with:');
    console.log('   MASTER: otavioalmeida137@gmail.com / Tavinho55@');
    console.log('   BILS: admin@bils.com / Admin@123');
    console.log('─'.repeat(50));
  });
}

export default app;