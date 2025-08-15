import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { logAudit, AUDIT_ACTIONS, AUDIT_ENTITIES } from '../middlewares/audit';
import { UserRole, UserStatus } from '@prisma/client';

export class UserController {
  /**
   * Listar usuários
   * MASTER vê todos, outros veem apenas do próprio tenant
   */
  async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const { page = 1, limit = 10, search, role, status } = req.query;

      const where: any = {
        deletedAt: null
      };

      // MASTER vê todos os usuários, outros apenas do próprio tenant
      if (req.user!.role !== 'MASTER') {
        where.tenantId = req.user!.tenantId;
      }

      if (search) {
        where.OR = [
          { name: { contains: search as string, mode: 'insensitive' } },
          { email: { contains: search as string, mode: 'insensitive' } }
        ];
      }

      if (role) {
        where.role = role;
      }

      if (status) {
        where.status = status;
      }

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          select: {
            id: true,
            email: true,
            name: true,
            phone: true,
            role: true,
            status: true,
            twoFAEnabled: true,
            lastLoginAt: true,
            createdAt: true,
            tenant: {
              select: {
                id: true,
                name: true,
                slug: true
              }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip: (Number(page) - 1) * Number(limit),
          take: Number(limit)
        }),
        prisma.user.count({ where })
      ]);

      res.json({
        success: true,
        data: users,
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
   * Criar usuário
   * MASTER pode criar qualquer usuário, LOCADORA_ADMIN só STAFF/CLIENTE do próprio tenant
   */
  async createUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, name, phone, role = 'CLIENTE', status = 'ACTIVE', tenantId } = req.body;

      // Verificar permissões
      if (req.user!.role === 'MASTER') {
        // MASTER pode criar qualquer usuário em qualquer tenant
      } else if (req.user!.role === 'LOCADORA_ADMIN') {
        // ADMIN só pode criar STAFF e CLIENTE no próprio tenant
        if (role === 'MASTER' || role === 'LOCADORA_ADMIN') {
          throw new AppError('Insufficient permissions to create this role', 403, 'INSUFFICIENT_PERMISSIONS');
        }
        if (tenantId && tenantId !== req.user!.tenantId) {
          throw new AppError('Cannot create users in other tenants', 403, 'TENANT_ACCESS_DENIED');
        }
      } else {
        throw new AppError('Insufficient permissions to create users', 403, 'INSUFFICIENT_PERMISSIONS');
      }

      // Verificar se usuário já existe no tenant
      const finalTenantId = tenantId || req.user!.tenantId;
      const existingUser = await prisma.user.findFirst({
        where: {
          email,
          tenantId: finalTenantId,
          deletedAt: null
        }
      });

      if (existingUser) {
        throw new AppError('User already exists in this tenant', 400, 'USER_ALREADY_EXISTS');
      }

      // Hash da senha
      const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '10');
      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

      // Criar usuário
      const user = await prisma.user.create({
        data: {
          email,
          passwordHash,
          name,
          phone: phone || null,
          role,
          status,
          tenantId: finalTenantId
        },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: true,
          status: true,
          twoFAEnabled: true,
          createdAt: true,
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true
            }
          }
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.USER_CREATED,
        entity: AUDIT_ENTITIES.USER,
        entityId: user.id,
        meta: { email, role, tenantId: finalTenantId }
      });

      logger.info(`User created: ${email} by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        message: 'User created successfully',
        data: user
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Obter usuário por ID
   */
  async getUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const where: any = {
        id,
        deletedAt: null
      };

      // Verificar acesso ao tenant
      if (req.user!.role !== 'MASTER') {
        where.tenantId = req.user!.tenantId;
      }

      const user = await prisma.user.findFirst({
        where,
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: true,
          status: true,
          twoFAEnabled: true,
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              plan: true,
              status: true
            }
          }
        }
      });

      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      res.json({
        success: true,
        data: user
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Atualizar usuário
   */
  async updateUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { email, name, phone, role, status } = req.body;

      const where: any = {
        id,
        deletedAt: null
      };

      // Verificar acesso ao tenant
      if (req.user!.role !== 'MASTER') {
        where.tenantId = req.user!.tenantId;
      }

      const existingUser = await prisma.user.findFirst({
        where,
        select: { id: true, email: true, name: true, phone: true, role: true, status: true }
      });

      if (!existingUser) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      // Verificar permissões para alterar role
      if (role && req.user!.role === 'LOCADORA_ADMIN') {
        if (role === 'MASTER' || role === 'LOCADORA_ADMIN') {
          throw new AppError('Insufficient permissions to assign this role', 403, 'INSUFFICIENT_PERMISSIONS');
        }
      }

      // Verificar se email já existe em outro usuário do mesmo tenant
      if (email && email !== existingUser.email) {
        const emailExists = await prisma.user.findFirst({
          where: {
            email,
            tenantId: req.user!.role === 'MASTER' ? undefined : req.user!.tenantId,
            id: { not: id },
            deletedAt: null
          }
        });

        if (emailExists) {
          throw new AppError('Email already exists', 400, 'EMAIL_ALREADY_EXISTS');
        }
      }

      const updatedUser = await prisma.user.update({
        where: { id },
        data: {
          ...(email && { email }),
          ...(name && { name }),
          ...(phone !== undefined && { phone }),
          ...(role && { role }),
          ...(status && { status })
        },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: true,
          status: true,
          twoFAEnabled: true,
          updatedAt: true,
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true
            }
          }
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.USER_UPDATED,
        entity: AUDIT_ENTITIES.USER,
        entityId: id,
        meta: {
          oldData: existingUser,
          newData: { email, name, phone, role, status }
        }
      });

      logger.info(`User updated: ${updatedUser.email} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'User updated successfully',
        data: updatedUser
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Deletar usuário (soft delete)
   */
  async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const where: any = {
        id,
        deletedAt: null
      };

      // Verificar acesso ao tenant
      if (req.user!.role !== 'MASTER') {
        where.tenantId = req.user!.tenantId;
      }

      const user = await prisma.user.findFirst({
        where,
        select: { id: true, email: true, name: true, role: true }
      });

      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      // Não permitir deletar próprio usuário
      if (user.id === req.user!.id) {
        throw new AppError('Cannot delete your own user', 400, 'CANNOT_DELETE_SELF');
      }

      // Soft delete
      await prisma.user.update({
        where: { id },
        data: { deletedAt: new Date() }
      });

      // Revogar todos os tokens do usuário
      await prisma.refreshToken.updateMany({
        where: {
          userId: id,
          revokedAt: null
        },
        data: {
          revokedAt: new Date()
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.USER_DELETED,
        entity: AUDIT_ENTITIES.USER,
        entityId: id,
        meta: { email: user.email, name: user.name, role: user.role }
      });

      logger.info(`User deleted: ${user.email} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'User deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle 2FA do usuário
   */
  async toggle2FA(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const where: any = {
        id,
        deletedAt: null
      };

      // Verificar acesso ao tenant
      if (req.user!.role !== 'MASTER') {
        where.tenantId = req.user!.tenantId;
      }

      const user = await prisma.user.findFirst({
        where,
        select: { id: true, email: true, twoFAEnabled: true }
      });

      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      const newStatus = !user.twoFAEnabled;

      await prisma.user.update({
        where: { id },
        data: { 
          twoFAEnabled: newStatus,
          ...(newStatus === false && { twoFASecret: null })
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: newStatus ? AUDIT_ACTIONS.TWO_FA_ENABLED : AUDIT_ACTIONS.TWO_FA_DISABLED,
        entity: AUDIT_ENTITIES.USER,
        entityId: id,
        meta: { email: user.email, adminAction: true }
      });

      logger.info(`2FA ${newStatus ? 'enabled' : 'disabled'} for user: ${user.email} by ${req.user!.email}`);

      res.json({
        success: true,
        message: `2FA ${newStatus ? 'enabled' : 'disabled'} successfully`,
        data: { twoFAEnabled: newStatus }
      });
    } catch (error) {
      next(error);
    }
  }
}
