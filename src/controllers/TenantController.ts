import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { logAudit, AUDIT_ACTIONS, AUDIT_ENTITIES } from '../middlewares/audit';
import { UserRole, TenantPlan, TenantStatus } from '@prisma/client';

export class TenantController {
  /**
   * Criar novo tenant (apenas MASTER)
   */
  async createTenant(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, slug, plan, status } = req.body;

      // Verificar se slug já existe
      const existingTenant = await prisma.tenant.findUnique({
        where: { slug }
      });

      if (existingTenant) {
        throw new AppError('Tenant slug already exists', 400, 'TENANT_SLUG_EXISTS');
      }

      // Criar tenant
      const tenant = await prisma.tenant.create({
        data: {
          name,
          slug,
          plan: plan || TenantPlan.BASIC,
          status: status || 'ACTIVE',
          // settings removido do schema
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.TENANT_CREATED,
        entity: AUDIT_ENTITIES.TENANT,
        entityId: tenant.id,
        meta: { name, slug, plan, status }
      });

      logger.info(`Tenant created: ${tenant.name} (${tenant.slug}) by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        message: 'Tenant created successfully',
        data: tenant
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Listar tenants (apenas MASTER)
   */
  async listTenants(req: Request, res: Response, next: NextFunction) {
    try {
      const { page = 1, limit = 10, search, plan, status } = req.query;

      const where: any = {
        deletedAt: null
      };

      if (search) {
        where.OR = [
          { name: { contains: search as string, mode: 'insensitive' } },
          { slug: { contains: search as string, mode: 'insensitive' } }
        ];
      }

      if (plan) {
        where.plan = plan;
      }

      if (status) {
        where.status = status;
      }

      const [tenants, total] = await Promise.all([
        prisma.tenant.findMany({
          where,
          include: {
            _count: {
              select: {
                users: {
                  where: { deletedAt: null }
                },
                // orders: true, // Não existe no schema atual
                // customers: true // Não existe no schema atual
              }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip: (Number(page) - 1) * Number(limit),
          take: Number(limit)
        }),
        prisma.tenant.count({ where })
      ]);

      res.json({
        success: true,
        data: tenants,
        meta: {
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.ceil(total / Number(limit))
        }
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Obter tenant por ID (apenas MASTER)
   */
  async getTenant(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const tenant = await prisma.tenant.findFirst({
        where: {
          id,
          deletedAt: null
        },
        include: {
          _count: {
            select: {
              users: {
                where: { deletedAt: null }
              },
              // orders: true, // Não existe no schema atual
              // customers: true, // Não existe no schema atual
              // products: true // Não existe no schema atual
            }
          },
          users: {
            where: { deletedAt: null },
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              status: true,
              lastLoginAt: true,
              createdAt: true
            },
            orderBy: { createdAt: 'desc' },
            take: 10
          }
        }
      });

      if (!tenant) {
        throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
      }

      res.json({
        success: true,
        data: tenant
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Atualizar tenant (apenas MASTER)
   */
  async updateTenant(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { name, plan, status } = req.body;

      const existingTenant = await prisma.tenant.findFirst({
        where: {
          id,
          deletedAt: null
        }
      });

      if (!existingTenant) {
        throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
      }

      const updatedTenant = await prisma.tenant.update({
        where: { id },
        data: {
          ...(name && { name }),
          ...(plan && { plan }),
          ...(status && { status })
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.TENANT_UPDATED,
        entity: AUDIT_ENTITIES.TENANT,
        entityId: id,
        meta: { 
          oldData: existingTenant,
          newData: { name, plan, status }
        }
      });

      logger.info(`Tenant updated: ${updatedTenant.name} (${updatedTenant.slug}) by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Tenant updated successfully',
        data: updatedTenant
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Deletar tenant (soft delete, apenas MASTER)
   */
  async deleteTenant(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const tenant = await prisma.tenant.findFirst({
        where: {
          id,
          deletedAt: null
        }
      });

      if (!tenant) {
        throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
      }

      // Soft delete do tenant e todos os usuários relacionados
      await prisma.$transaction(async (tx) => {
        // Soft delete dos usuários do tenant
        await tx.user.updateMany({
          where: { tenantId: id },
          data: { deletedAt: new Date() }
        });

        // Soft delete do tenant
        await tx.tenant.update({
          where: { id },
          data: { deletedAt: new Date() }
        });
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.TENANT_DELETED,
        entity: AUDIT_ENTITIES.TENANT,
        entityId: id,
        meta: { name: tenant.name, slug: tenant.slug }
      });

      logger.info(`Tenant deleted: ${tenant.name} (${tenant.slug}) by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Tenant deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Suspender/Ativar tenant (apenas MASTER)
   */
  async toggleTenantStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const tenant = await prisma.tenant.findFirst({
        where: {
          id,
          deletedAt: null
        }
      });

      if (!tenant) {
        throw new AppError('Tenant not found', 404, 'TENANT_NOT_FOUND');
      }

      const newStatus = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

      const updatedTenant = await prisma.tenant.update({
        where: { id },
        data: { status: newStatus }
      });

      // Log de auditoria
      await logAudit(req, {
        action: newStatus === 'ACTIVE' ? AUDIT_ACTIONS.TENANT_ACTIVATED : AUDIT_ACTIONS.TENANT_SUSPENDED,
        entity: AUDIT_ENTITIES.TENANT,
        entityId: id,
        meta: { oldStatus: tenant.status, newStatus }
      });

      logger.info(`Tenant ${newStatus.toLowerCase()}: ${tenant.name} (${tenant.slug}) by ${req.user!.email}`);

      res.json({
        success: true,
        message: `Tenant ${newStatus.toLowerCase()} successfully`,
        data: updatedTenant
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Obter estatísticas globais dos tenants (apenas MASTER)
   */
  async getTenantStats(req: Request, res: Response, next: NextFunction) {
    try {
      const [
        totalTenants,
        activeTenants,
        suspendedTenants,
        totalUsers,
        recentTenants
      ] = await Promise.all([
        prisma.tenant.count({
          where: { deletedAt: null }
        }),
        prisma.tenant.count({
          where: { status: 'ACTIVE', deletedAt: null }
        }),
        prisma.tenant.count({
          where: { status: 'SUSPENDED', deletedAt: null }
        }),
        prisma.user.count({
          where: { 
            role: { not: UserRole.MASTER },
            deletedAt: null 
          }
        }),
        prisma.tenant.findMany({
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: {
            _count: {
              select: {
                users: {
                  where: { deletedAt: null }
                }
              }
            }
          }
        })
      ]);

      // Estatísticas por plano
      const planStats = await prisma.tenant.groupBy({
        by: ['plan'],
        where: { deletedAt: null },
        _count: {
          plan: true
        }
      });

      res.json({
        success: true,
        data: {
          totals: {
            tenants: totalTenants,
            activeTenants,
            suspendedTenants,
            users: totalUsers
          },
          planDistribution: planStats,
          recentTenants
        }
      });
    } catch (error) {
      next(error);
    }
  }
}
