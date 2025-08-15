import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { logger } from '../config/logger';

export function auditLogger(req: Request, res: Response, next: NextFunction) {
  // Skip audit for certain routes
  const skipRoutes = ['/health', '/api-docs', '/uploads'];
  const skipMethods = ['GET', 'HEAD', 'OPTIONS'];
  
  if (skipRoutes.some(route => req.path.startsWith(route)) || skipMethods.includes(req.method)) {
    return next();
  }

  const originalSend = res.send;
  let responseBody: any;

  // Capture response body
  res.send = function (body: any) {
    responseBody = body;
    return originalSend.call(this, body);
  };

  res.on('finish', async () => {
    try {
      // Only log if we have user and tenant info
      if (!req.user || !req.tenant) {
        return;
      }

      // Determine entity and action from route
      const pathParts = req.path.split('/').filter(Boolean);
      const entity = pathParts[1] || 'unknown'; // Skip 'api'
      const entityId = pathParts[2] || null;

      let action = 'unknown';
      switch (req.method) {
        case 'POST':
          action = 'create';
          break;
        case 'PUT':
        case 'PATCH':
          action = 'update';
          break;
        case 'DELETE':
          action = 'delete';
          break;
        default:
          action = req.method.toLowerCase();
      }

      // Parse response to check if successful
      let isSuccess = res.statusCode < 400;
      let newData = null;

      if (isSuccess && responseBody) {
        try {
          const parsedResponse = typeof responseBody === 'string' ? JSON.parse(responseBody) : responseBody;
          if (parsedResponse.data) {
            newData = parsedResponse.data;
          }
        } catch (e) {
          // Ignore JSON parse errors
        }
      }

      // Only log successful operations
      if (isSuccess) {
        await prisma.audit.create({
          data: {
            action,
            entity,
            entityId: entityId || 'bulk',
            oldData: null, // Would need to fetch before update for this
            newData,
            userAgent: req.get('User-Agent'),
            ipAddress: req.ip,
            userId: req.user.id,
            tenantId: req.tenant.id
          }
        });
      }
    } catch (error) {
      logger.error('Failed to create audit log:', error);
    }
  });

  next();
}
