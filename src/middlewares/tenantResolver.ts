import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from './errorHandler';
import { logger } from '../config/logger';

declare global {
  namespace Express {
    interface Request {
      tenant?: {
        id: string;
        name: string;
        slug: string;
        plan: string;
        status: string;
        settings?: any;
      } | null;
    }
  }
}

/**
 * Middleware para resolver o tenant baseado no X-Tenant header ou subdomínio
 * Define req.tenant como null para usuários MASTER
 */
export async function tenantResolver(req: Request, res: Response, next: NextFunction) {
  try {
    // Rotas que não precisam de resolução de tenant
    const skipRoutes = [
      '/health', 
      '/api-docs', 
      '/api/auth/login',
      '/api/auth/refresh',
      '/api/auth/forgot-password',
      '/api/auth/reset-password'
    ];
    
    if (skipRoutes.some(route => req.path.startsWith(route))) {
      req.tenant = null;
      return next();
    }

    let tenantSlug: string | null = null;

    // 1. Tentar obter do header X-Tenant (prioridade)
    if (req.headerContext?.tenantSlug) {
      tenantSlug = req.headerContext.tenantSlug;
    }

    // 2. Tentar obter do subdomínio
    if (!tenantSlug) {
      const host = req.get('host');
      if (host) {
        const subdomain = host.split('.')[0];
        if (subdomain && subdomain !== 'www' && subdomain !== 'api' && subdomain !== 'localhost') {
          tenantSlug = subdomain;
        }
      }
    }

    // Se não há tenant slug, assume que é uma operação MASTER
    if (!tenantSlug) {
      req.tenant = null;
      return next();
    }

    // Buscar tenant no banco
    const tenant = await prisma.tenant.findFirst({
      where: { 
        slug: tenantSlug,
        status: 'ACTIVE',
        deletedAt: null
      },
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        status: true
      }
    });

    if (!tenant) {
      throw new AppError('Tenant not found or inactive', 404, 'TENANT_NOT_FOUND');
    }

    // Anexar tenant à requisição
    req.tenant = tenant;

    logger.debug(`Tenant resolved: ${tenant.slug} (${tenant.id})`);

    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Middleware que exige que um tenant seja especificado
 * Usado em rotas que só funcionam no contexto de uma locadora
 */
export function requireTenant(req: Request, res: Response, next: NextFunction) {
  if (!req.tenant) {
    throw new AppError('This operation requires a tenant context', 400, 'TENANT_REQUIRED');
  }
  next();
}
