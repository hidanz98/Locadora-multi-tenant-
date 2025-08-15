# 🏪 Locadora Multi-tenant API

Sistema completo de locadora multi-tenant com autenticação JWT, RBAC (Role-Based Access Control) e auditoria completa.

## 🚀 Funcionalidades

### 🔐 Autenticação & Autorização
- **JWT** com Access Token e Refresh Token
- **Multi-tenancy** via header `X-Tenant` ou subdomain
- **RBAC** com 4 níveis de acesso:
  - `MASTER` - Controle total do sistema
  - `LOCADORA_ADMIN` - Gerencia tenant específico
  - `LOCADORA_STAFF` - Operações limitadas
  - `CLIENTE` - Acesso básico
- **2FA** opcional com OTP
- **Auditoria** completa de ações

### 🏢 Multi-tenancy
- Isolamento completo entre tenants
- Gerenciamento de usuários por tenant
- Planos diferenciados (BASIC, PREMIUM, SUPER_PREMIUM)
- Soft delete para segurança

## 🛠️ Tecnologias

### Backend
- **Node.js 20+** com TypeScript
- **Express.js** - Framework web
- **Prisma ORM** - Database ORM
- **PostgreSQL** - Banco de dados
- **JWT** - Autenticação
- **Bcrypt** - Hash de senhas
- **OTPLib** - 2FA
- **Zod** - Validação de schemas
- **Winston** - Logging
- **Swagger** - Documentação da API

### DevOps
- **Docker** - Containerização do PostgreSQL
- **ts-node-dev** - Desenvolvimento
- **ESLint** - Linting

## 📦 Instalação

### Pré-requisitos
- Node.js 20+
- Docker
- Git

### 1. Clone o repositório
```bash
git clone https://github.com/hidanz98/Locadora-multi-tenant-.git
cd Locadora-multi-tenant-
```

### 2. Instale as dependências
```bash
npm install
```

### 3. Configure o ambiente
```bash
cp .env.example .env
# Edite o .env com suas configurações
```

### 4. Inicie o PostgreSQL (Docker)
```bash
docker run -d --name pg-locadora \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=locadora \
  -e POSTGRES_HOST_AUTH_METHOD=trust \
  -p 5432:5432 postgres:13
```

### 5. Execute as migrações
```bash
npx prisma migrate dev
```

### 6. Execute o seed
```bash
npx prisma db seed
```

### 7. Inicie o servidor
```bash
npm run dev
```

## 🔧 Scripts Disponíveis

```bash
npm run dev          # Servidor de desenvolvimento
npm run build        # Build para produção
npm run start        # Servidor de produção
npm run db:migrate   # Executar migrações
npm run db:seed      # Popular banco com dados iniciais
npm run db:test      # Testar conexão com banco
npm run lint         # Verificar código
```

## 📚 API Endpoints

### 🔐 Autenticação (`/auth`)
```bash
POST   /auth/login              # Login
POST   /auth/refresh            # Renovar token
POST   /auth/logout             # Logout
POST   /auth/invite             # Convidar usuário
POST   /auth/accept-invite      # Aceitar convite
POST   /auth/forgot-password    # Esqueci minha senha
POST   /auth/reset-password     # Redefinir senha
POST   /auth/2fa/setup          # Configurar 2FA
POST   /auth/2fa/verify         # Verificar 2FA
POST   /auth/2fa/disable        # Desabilitar 2FA
```

### 👥 Usuários (`/users`)
```bash
GET    /users                   # Listar usuários
POST   /users                   # Criar usuário
GET    /users/:id               # Obter usuário
PUT    /users/:id               # Atualizar usuário
DELETE /users/:id               # Deletar usuário
PATCH  /users/:id/toggle-2fa    # Toggle 2FA
```

### 🏢 Tenants (`/tenants`) - MASTER only
```bash
GET    /tenants                 # Listar tenants
POST   /tenants                 # Criar tenant
GET    /tenants/:id             # Obter tenant
PUT    /tenants/:id             # Atualizar tenant
DELETE /tenants/:id             # Deletar tenant
PATCH  /tenants/:id/toggle-status # Ativar/Suspender tenant
GET    /tenants/stats           # Estatísticas
```

### 👤 Perfil (`/profile`)
```bash
GET    /profile/me              # Meu perfil
PUT    /profile/me              # Atualizar perfil
POST   /profile/change-password # Alterar senha
POST   /profile/toggle-2fa      # Toggle 2FA pessoal
GET    /profile/sessions        # Sessões ativas
DELETE /profile/sessions/:id    # Revogar sessão
POST   /profile/sessions/revoke-all # Revogar todas
```

## 🧪 Testando a API

### Usuários de Teste
```bash
# MASTER
Email: otavioalmeida137@gmail.com
Senha: Tavinho55@

# ADMIN BILS
Email: admin@bils.com
Senha: Admin@123
```

### Exemplo de Login
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "otavioalmeida137@gmail.com",
    "password": "Tavinho55@"
  }'
```

### Headers Multi-tenant
```bash
# Para operações em tenant específico
X-Tenant: bils
X-Request-Id: req_123456
X-Actor: user_id
Authorization: Bearer <jwt_token>
```

## 📖 Documentação

### Swagger UI
Acesse: `http://localhost:3000/api-docs`

### Health Check
Acesse: `http://localhost:3000/health`

## 🏗️ Arquitetura

```
src/
├── config/          # Configurações (DB, JWT, Logger)
├── controllers/     # Controllers da API
├── middlewares/     # Middlewares customizados
├── routes/          # Definição das rotas
├── types/           # Tipos TypeScript
├── utils/           # Utilitários e schemas Zod
└── app.ts           # Aplicação principal

prisma/
├── schema.prisma    # Schema do banco
└── seed.ts          # Dados iniciais
```

## 🔒 Segurança

- **JWT** com rotação de tokens
- **Bcrypt** para hash de senhas (10 rounds)
- **Rate limiting** via middleware
- **CORS** configurado
- **Helmet** para headers de segurança
- **Validação** rigorosa com Zod
- **Auditoria** de todas as ações sensíveis

## 🔄 Multi-tenancy

### Resolução de Tenant
1. Header `X-Tenant: slug`
2. Subdomain `tenant.domain.com`
3. Fallback para tenant do usuário

### Isolamento de Dados
- Todos os dados são filtrados por `tenantId`
- MASTER tem acesso global
- Outros roles limitados ao próprio tenant

## 📊 Auditoria

Todas as ações importantes são logadas:
- Login/Logout
- CRUD de usuários
- CRUD de tenants
- Alterações de perfil
- Configurações de 2FA

## 🚀 Deploy

### Variáveis de Ambiente
```bash
DATABASE_URL=postgresql://user:pass@host:5432/db
JWT_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
BCRYPT_ROUNDS=10
PORT=3000
NODE_ENV=production
```

### Docker Compose (Produção)
```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - DATABASE_URL=postgresql://postgres:postgres@db:5432/locadora
    depends_on:
      - db

  db:
    image: postgres:13
    environment:
      POSTGRES_DB: locadora
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

## 🤝 Contribuição

1. Fork o projeto
2. Crie uma branch (`git checkout -b feature/nova-funcionalidade`)
3. Commit suas mudanças (`git commit -am 'Adiciona nova funcionalidade'`)
4. Push para a branch (`git push origin feature/nova-funcionalidade`)
5. Abra um Pull Request

## 📄 Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.

## 👨‍💻 Autor

**hidanz98**
- GitHub: [@hidanz98](https://github.com/hidanz98)

---

⭐ Se este projeto te ajudou, deixe uma estrela!