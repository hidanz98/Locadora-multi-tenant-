import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

export interface HeaderContext {
  tenantSlug?: string;
  requestId: string;
  actor?: string;
}

declare global {
  namespace Express {
    interface Request {
      headerContext: HeaderContext;
    }
  }
}

/**
 * Middleware para processar headers especiais da aplicação
 * - X-Tenant: slug do tenant para operações multi-tenant
 * - X-Request-Id: ID único da requisição (gera se não fornecido)
 * - X-Actor: identificação do ator da requisição
 */
export const headersMiddleware = (req: Request, res: Response, next: NextFunction) => {
  const tenantSlug = req.headers['x-tenant'] as string;
  const requestId = (req.headers['x-request-id'] as string) || uuidv4();
  const actor = req.headers['x-actor'] as string;

  // Injeta o contexto dos headers na requisição
  req.headerContext = {
    tenantSlug: tenantSlug?.trim() || undefined,
    requestId,
    actor: actor?.trim() || undefined
  };

  // Adiciona o request ID no header de resposta para rastreamento
  res.setHeader('X-Request-Id', requestId);

  next();
};
