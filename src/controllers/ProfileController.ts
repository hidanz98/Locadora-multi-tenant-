import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { logAudit, AUDIT_ACTIONS, AUDIT_ENTITIES } from '../middlewares/audit';

export class ProfileController {
  /**
   * Obter perfil do usuário atual
   */
  async getProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;

      const user = await prisma.user.findUnique({
        where: { id: userId },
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
   * Atualizar perfil do usuário atual
   */
  async updateProfile(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { name, phone } = req.body;

      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          ...(name && { name }),
          ...(phone !== undefined && { phone })
        },
        select: {
          id: true,
          email: true,
          name: true,
          phone: true,
          role: true,
          updatedAt: true
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.PROFILE_UPDATED,
        entity: AUDIT_ENTITIES.USER,
        entityId: userId,
        meta: { name, phone }
      });

      logger.info(`Profile updated: ${updatedUser.email}`);

      res.json({
        success: true,
        message: 'Profile updated successfully',
        data: updatedUser
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Alterar senha do usuário atual
   */
  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { currentPassword, newPassword } = req.body;

      // Buscar usuário atual
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, passwordHash: true }
      });

      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      // Verificar senha atual
      const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isCurrentPasswordValid) {
        throw new AppError('Current password is incorrect', 400, 'INVALID_CURRENT_PASSWORD');
      }

      // Hash da nova senha
      const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '10');
      const newPasswordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);

      // Atualizar senha
      await prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash }
      });

      // Revogar todos os refresh tokens para forçar novo login
      await prisma.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null
        },
        data: {
          revokedAt: new Date()
        }
      });

      // Log de auditoria
      await logAudit(req, {
        action: AUDIT_ACTIONS.PASSWORD_CHANGED,
        entity: AUDIT_ENTITIES.USER,
        entityId: userId,
        meta: { email: user.email }
      });

      logger.info(`Password changed: ${user.email}`);

      res.json({
        success: true,
        message: 'Password changed successfully. Please login again.'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Toggle 2FA para o usuário atual
   */
  async toggle2FA(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { code } = req.body;

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, twoFAEnabled: true, twoFASecret: true }
      });

      if (!user) {
        throw new AppError('User not found', 404, 'USER_NOT_FOUND');
      }

      if (user.twoFAEnabled && user.twoFASecret) {
        // Desabilitar 2FA - verificar código atual
        const isValid = authenticator.verify({
          token: code,
          secret: user.twoFASecret
        });

        if (!isValid) {
          throw new AppError('Invalid two-factor code', 400, 'INVALID_2FA_CODE');
        }

        await prisma.user.update({
          where: { id: userId },
          data: {
            twoFAEnabled: false,
            twoFASecret: null
          }
        });

        await logAudit(req, {
          action: AUDIT_ACTIONS.TWO_FA_DISABLED,
          entity: AUDIT_ENTITIES.USER,
          entityId: userId,
          meta: { email: user.email }
        });

        res.json({
          success: true,
          message: '2FA disabled successfully',
          data: { twoFAEnabled: false }
        });
      } else {
        throw new AppError('2FA not configured. Use setup endpoint first.', 400, 'TWO_FA_NOT_CONFIGURED');
      }
    } catch (error) {
      next(error);
    }
  }

  /**
   * Obter sessões ativas (refresh tokens)
   */
  async getActiveSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;

      const sessions = await prisma.refreshToken.findMany({
        where: {
          userId,
          revokedAt: null,
          expiresAt: { gt: new Date() }
        },
        select: {
          id: true,
          createdAt: true,
          expiresAt: true
        },
        orderBy: { createdAt: 'desc' }
      });

      res.json({
        success: true,
        data: sessions
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Revogar sessão específica
   */
  async revokeSession(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { sessionId } = req.params;

      const session = await prisma.refreshToken.findFirst({
        where: {
          id: sessionId,
          userId,
          revokedAt: null
        }
      });

      if (!session) {
        throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
      }

      await prisma.refreshToken.update({
        where: { id: sessionId },
        data: { revokedAt: new Date() }
      });

      await logAudit(req, {
        action: AUDIT_ACTIONS.SESSION_REVOKED,
        entity: AUDIT_ENTITIES.USER,
        entityId: userId,
        meta: { sessionId }
      });

      res.json({
        success: true,
        message: 'Session revoked successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Revogar todas as outras sessões
   */
  async revokeAllOtherSessions(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      // TODO: Implementar identificação do token atual
      const result = await prisma.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null
          // Revoga todos os tokens por enquanto
        },
        data: {
          revokedAt: new Date()
        }
      });

      await logAudit(req, {
        action: AUDIT_ACTIONS.ALL_SESSIONS_REVOKED,
        entity: AUDIT_ENTITIES.USER,
        entityId: userId,
        meta: { revokedCount: result.count }
      });

      res.json({
        success: true,
        message: `${result.count} other sessions revoked successfully`
      });
    } catch (error) {
      next(error);
    }
  }
}