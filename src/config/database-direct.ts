import { Client } from 'pg';
import { logger } from './logger';

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/locadora';

export class DirectDatabaseClient {
  private client: Client;

  constructor() {
    this.client = new Client({
      host: 'localhost',
      port: 5432,
      database: 'locadora',
      user: 'postgres',
      password: 'postgres',
    });
  }

  async connect() {
    try {
      await this.client.connect();
      logger.info('Direct database connection established');
    } catch (error) {
      logger.error('Failed to connect to database directly:', error);
      throw error;
    }
  }

  async disconnect() {
    try {
      await this.client.end();
      logger.info('Direct database connection closed');
    } catch (error) {
      logger.error('Error closing database connection:', error);
    }
  }

  async query(text: string, params?: any[]): Promise<any> {
    try {
      const result = await this.client.query(text, params);
      return result;
    } catch (error) {
      logger.error('Database query error:', { text, params, error });
      throw error;
    }
  }

  // Método para buscar usuário para login
  async findUserByEmail(email: string) {
    const query = `
      SELECT 
        u.id, u.email, u."passwordHash", u.name, u.phone, u.role, u.status, 
        u."twoFAEnabled", u."twoFASecret", u."lastLoginAt", u."createdAt", u."tenantId",
        t.id as tenant_id, t.name as tenant_name, t.slug as tenant_slug, t.status as tenant_status
      FROM users u
      LEFT JOIN tenants t ON u."tenantId" = t.id
      WHERE u.email = $1 AND u.status = 'ACTIVE' AND u."deletedAt" IS NULL
      LIMIT 1
    `;
    
    const result = await this.query(query, [email]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    const row = result.rows[0];
    return {
      id: row.id,
      email: row.email,
      passwordHash: row.passwordHash,
      name: row.name,
      phone: row.phone,
      role: row.role,
      status: row.status,
      twoFAEnabled: row.twoFAEnabled,
      twoFASecret: row.twoFASecret,
      lastLoginAt: row.lastLoginAt,
      createdAt: row.createdAt,
      tenantId: row.tenantId,
      tenant: row.tenant_id ? {
        id: row.tenant_id,
        name: row.tenant_name,
        slug: row.tenant_slug,
        status: row.tenant_status
      } : null
    };
  }

  // Método para criar refresh token
  async createRefreshToken(tokenData: { id: string, token: string, userId: string, expiresAt: Date }) {
    const query = `
      INSERT INTO refresh_tokens (id, token, "userId", "expiresAt", "createdAt")
      VALUES ($1, $2, $3, $4, NOW())
      RETURNING *
    `;
    
    const result = await this.query(query, [
      tokenData.id,
      tokenData.token,
      tokenData.userId,
      tokenData.expiresAt
    ]);
    
    return result.rows[0];
  }

  // Método para atualizar último login
  async updateLastLogin(userId: string) {
    const query = `
      UPDATE users 
      SET "lastLoginAt" = NOW(), "updatedAt" = NOW()
      WHERE id = $1
      RETURNING "lastLoginAt"
    `;
    
    const result = await this.query(query, [userId]);
    return result.rows[0];
  }

  // Método para buscar refresh token
  async findRefreshToken(tokenId: string, token: string) {
    const query = `
      SELECT 
        rt.id, rt.token, rt."expiresAt", rt."revokedAt", rt."createdAt",
        u.id as user_id, u.email as user_email, u.role as user_role, 
        u."tenantId" as user_tenant_id, u.status as user_status, u."deletedAt" as user_deleted_at
      FROM refresh_tokens rt
      JOIN users u ON rt."userId" = u.id
      WHERE rt.id = $1 AND rt.token = $2 AND rt."revokedAt" IS NULL AND rt."expiresAt" > NOW()
      LIMIT 1
    `;
    
    const result = await this.query(query, [tokenId, token]);
    
    if (result.rows.length === 0) {
      return null;
    }
    
    const row = result.rows[0];
    return {
      id: row.id,
      token: row.token,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt,
      createdAt: row.createdAt,
      user: {
        id: row.user_id,
        email: row.user_email,
        role: row.user_role,
        tenantId: row.user_tenant_id,
        status: row.user_status,
        deletedAt: row.user_deleted_at
      }
    };
  }

  // Método para revogar tokens
  async revokeUserTokens(userId: string) {
    const query = `
      UPDATE refresh_tokens 
      SET "revokedAt" = NOW()
      WHERE "userId" = $1 AND "revokedAt" IS NULL
      RETURNING count(*)
    `;
    
    const result = await this.query(query, [userId]);
    return result.rowCount;
  }

  // Método para inserir log de auditoria
  async insertAuditLog(logData: {
    action: string;
    entity: string;
    entityId?: string;
    meta?: any;
    userId?: string;
    tenantId?: string | null;
  }) {
    const query = `
      INSERT INTO audit_logs (id, action, entity, "entityId", meta, "userId", "tenantId", "createdAt")
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, NOW())
      RETURNING *
    `;
    
    const result = await this.query(query, [
      logData.action,
      logData.entity,
      logData.entityId || null,
      logData.meta ? JSON.stringify(logData.meta) : null,
      logData.userId || null,
      logData.tenantId || null
    ]);
    
    return result.rows[0];
  }
}

// Instância global
export const directDb = new DirectDatabaseClient();
