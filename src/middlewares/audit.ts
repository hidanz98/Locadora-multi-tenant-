import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { logger } from '../config/logger';

export interface AuditData {
  action: string;
  entity: string;
  entityId?: string;
  meta?: Record<string, any>;
}

/**
 * Função helper para registrar eventos de auditoria
 */
export async function logAudit(
  req: Request,
  data: AuditData
): Promise<void> {
  try {
    const ip = req.ip || req.connection.remoteAddress || 'unknown';
    
    await prisma.auditLog.create({
      data: {
        action: data.action,
        entity: data.entity,
        entityId: data.entityId || null,
        meta: data.meta || undefined,
        tenantId: req.tenant?.id || null,
        userId: req.user?.id || null
      }
    });

    logger.info(`Audit log created: ${data.action} on ${data.entity}`, {
      userId: req.user?.id,
      tenantId: req.tenant?.id,
      entityId: data.entityId,
      ip
    });
  } catch (error) {
    logger.error('Failed to create audit log:', error);
    // Não falha a operação principal se a auditoria falhar
  }
}

/**
 * Middleware para auditoria automática baseada em rotas
 */
export function auditMiddleware(action: string, entity: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Salvar dados originais para comparação
    const originalSend = res.json;
    
    res.json = function(data: any) {
      // Registrar auditoria após resposta bem-sucedida
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const entityId = req.params.id || data?.id;
        
        setImmediate(async () => {
          await logAudit(req, {
            action,
            entity,
            entityId,
            meta: {
              method: req.method,
              path: req.path,
              userAgent: req.get('User-Agent'),
              body: req.method !== 'GET' ? req.body : undefined,
              query: req.query
            }
          });
        });
      }
      
      return originalSend.call(this, data);
    };

    next();
  };
}

/**
 * Constantes para ações de auditoria
 */
export const AUDIT_ACTIONS = {
  // Autenticação
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILED: 'LOGIN_FAILED',
  LOGOUT: 'LOGOUT',
  PASSWORD_RESET: 'PASSWORD_RESET',
  PASSWORD_CHANGED: 'PASSWORD_CHANGED',
  TWO_FA_ENABLED: 'TWO_FA_ENABLED',
  TWO_FA_DISABLED: 'TWO_FA_DISABLED',
  PROFILE_UPDATED: 'PROFILE_UPDATED',
  SESSION_REVOKED: 'SESSION_REVOKED',
  ALL_SESSIONS_REVOKED: 'ALL_SESSIONS_REVOKED',
  
  // Usuários
  USER_CREATED: 'USER_CREATED',
  USER_UPDATED: 'USER_UPDATED',
  USER_DELETED: 'USER_DELETED',
  USER_INVITED: 'USER_INVITED',
  USER_ACTIVATED: 'USER_ACTIVATED',
  USER_SUSPENDED: 'USER_SUSPENDED',
  
  // Tenants
  TENANT_CREATED: 'TENANT_CREATED',
  TENANT_UPDATED: 'TENANT_UPDATED',
  TENANT_DELETED: 'TENANT_DELETED',
  TENANT_SUSPENDED: 'TENANT_SUSPENDED',
  TENANT_ACTIVATED: 'TENANT_ACTIVATED',
  
  // Dados sensíveis
  SENSITIVE_DATA_ACCESSED: 'SENSITIVE_DATA_ACCESSED',
  SENSITIVE_DATA_EXPORTED: 'SENSITIVE_DATA_EXPORTED',
  
  // Sistema
  SYSTEM_CONFIG_CHANGED: 'SYSTEM_CONFIG_CHANGED',
  PERMISSIONS_CHANGED: 'PERMISSIONS_CHANGED'
} as const;

/**
 * Constantes para entidades de auditoria
 */
export const AUDIT_ENTITIES = {
  USER: 'Users',
  TENANT: 'Tenants',
  CUSTOMER: 'Customers',
  ORDER: 'Orders',
  PRODUCT: 'Products',
  CONTRACT: 'Contracts',
  PAYMENT: 'Payments',
  SYSTEM: 'System'
} as const;
