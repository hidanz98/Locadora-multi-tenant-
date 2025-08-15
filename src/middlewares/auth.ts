import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JWTPayload } from '../config/jwt';
import { prisma } from '../config/database';
import { AppError } from './errorHandler';
import { UserRole } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        name: string;
        role: UserRole;
        tenantId: string | null;
      };
    }
  }
}

/**
 * Middleware de autenticação obrigatória
 * Verifica JWT e anexa informações do usuário na requisição
 */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.get('Authorization');
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Access token required', 401, 'TOKEN_REQUIRED');
    }

    const token = authHeader.substring(7);
    const payload = verifyAccessToken(token);

    // Verificar se o tenant do token bate com o tenant resolvido
    if (req.tenant && payload.tenantId !== req.tenant.id) {
      throw new AppError('Token tenant mismatch', 403, 'TENANT_MISMATCH');
    }

    // Para usuários MASTER, o tenantId deve ser null
    if (payload.role === 'MASTER' && payload.tenantId !== null) {
      throw new AppError('Invalid token for MASTER user', 403, 'INVALID_MASTER_TOKEN');
    }

    // Para usuários não-MASTER, o tenantId deve existir
    if (payload.role !== 'MASTER' && !payload.tenantId) {
      throw new AppError('Invalid token for tenant user', 403, 'INVALID_TENANT_TOKEN');
    }

    // Anexar informações do usuário à requisição
    req.user = {
      id: payload.userId,
      email: payload.email,
      name: '', // TODO: buscar do banco se necessário
      role: payload.role as UserRole,
      tenantId: payload.tenantId
    };

    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
    } else {
      next(new AppError('Invalid access token', 401, 'INVALID_TOKEN'));
    }
  }
}

/**
 * Middleware para exigir papéis específicos
 */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError('Insufficient permissions', 403, 'INSUFFICIENT_PERMISSIONS'));
    }

    next();
  };
}

/**
 * Middleware para exigir qualquer um dos papéis especificados
 */
export function requireAnyRole(...roles: UserRole[]) {
  return requireRole(...roles);
}

/**
 * Middleware que exige que o usuário pertença ao mesmo tenant da requisição
 * Usuários MASTER podem acessar qualquer tenant
 */
export function requireTenantMatch(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError('Authentication required', 401, 'AUTH_REQUIRED'));
  }

  // MASTER pode acessar qualquer tenant
  if (req.user.role === 'MASTER') {
    return next();
  }

  // Outros usuários devem pertencer ao tenant da requisição
  if (req.tenant && req.user.tenantId !== req.tenant.id) {
    return next(new AppError('Access denied to this tenant', 403, 'TENANT_ACCESS_DENIED'));
  }

  next();
}

/**
 * Middleware de autenticação opcional
 * Anexa informações do usuário se o token for válido, mas não falha se não houver token
 */
export function optionalAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.get('Authorization');
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      const payload = verifyAccessToken(token);

      req.user = {
        id: payload.userId,
        email: payload.email,
        name: '', // TODO: buscar do banco se necessário
        role: payload.role as UserRole,
        tenantId: payload.tenantId
      };
    }

    next();
  } catch (error) {
    // Continue sem autenticação para auth opcional
    next();
  }
}

// Aliases para compatibilidade
export const authenticate = requireAuth;
export const authorize = requireRole;
