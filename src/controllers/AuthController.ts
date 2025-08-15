import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { v4 as uuidv4 } from 'uuid';

import { prisma } from '../config/database';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../config/jwt';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { logAudit, AUDIT_ACTIONS, AUDIT_ENTITIES } from '../middlewares/audit';
import { UserRole, UserStatus } from '@prisma/client';

export class AuthController {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, twoFactorCode } = req.body;

      // Buscar usuário
      const user = await prisma.user.findFirst({
        where: {
          email,
          status: UserStatus.ACTIVE,
          deletedAt: null
        },
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              status: true
            }
          }
        }
      });

      if (!user) {
        await logAudit(req, {
          action: AUDIT_ACTIONS.LOGIN_FAILED,
          entity: AUDIT_ENTITIES.USER,
          entityId: undefined,
          meta: { email, reason: 'user_not_found_or_inactive' }
        });
        throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
      }

      // Verificar se o tenant está ativo (se não for MASTER)
      if (user.role !== UserRole.MASTER && user.tenant?.status !== 'ACTIVE') {
        await logAudit(req, {
          action: AUDIT_ACTIONS.LOGIN_FAILED,
          entity: AUDIT_ENTITIES.USER,
          entityId: user.id,
          meta: { email, reason: 'tenant_inactive' }
        });
        throw new AppError('Tenant is inactive', 403, 'TENANT_INACTIVE');
      }

      // Verificar senha
      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        await logAudit(req, {
          action: AUDIT_ACTIONS.LOGIN_FAILED,
          entity: AUDIT_ENTITIES.USER,
          entityId: user.id,
          meta: { email, reason: 'invalid_password' }
        });
        throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
      }

      // Verificar 2FA se habilitado
      if (user.twoFAEnabled && user.twoFASecret) {
        if (!twoFactorCode) {
          throw new AppError('Two-factor authentication code required', 400, 'TWO_FA_REQUIRED');
        }

        const isValidCode = authenticator.verify({
          token: twoFactorCode,
          secret: user.twoFASecret
        });

        if (!isValidCode) {
          await logAudit(req, {
            action: AUDIT_ACTIONS.LOGIN_FAILED,
            entity: AUDIT_ENTITIES.USER,
            entityId: user.id,
            meta: { email, reason: 'invalid_2fa_code' }
          });
          throw new AppError('Invalid two-factor authentication code', 400, 'INVALID_2FA_CODE');
        }
      }

      // Gerar tokens
      const tokenId = uuidv4();
      const accessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        tokenId
      });

      const refreshToken = generateRefreshToken({
        userId: user.id,
        tokenId
      });

      // Salvar refresh token
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 dias
      await prisma.refreshToken.create({
        data: {
          id: tokenId,
          token: refreshToken,
          userId: user.id,
          expiresAt
        }
      });

      // Atualizar último login
      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      });

      // Log de sucesso
      await logAudit(req, {
        action: AUDIT_ACTIONS.LOGIN_SUCCESS,
        entity: AUDIT_ENTITIES.USER,
        entityId: user.id,
        meta: { email }
      });

      logger.info(`User logged in: ${email}`);

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            tenant: user.tenant
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;

      // Verificar refresh token
      const payload = verifyRefreshToken(refreshToken);
      
      // Buscar token no banco
      const storedToken = await prisma.refreshToken.findFirst({
        where: {
          id: payload.tokenId,
          token: refreshToken,
          revokedAt: null,
          expiresAt: { gt: new Date() }
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              role: true,
              tenantId: true,
              status: true,
              deletedAt: true
            }
          }
        }
      });

      if (!storedToken || storedToken.user.status !== UserStatus.ACTIVE || storedToken.user.deletedAt) {
        throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
      }

      const user = storedToken.user;

      // Gerar novo access token
      const newAccessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        tokenId: payload.tokenId
      });

      res.json({
        success: true,
        data: {
          accessToken: newAccessToken
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar revogação do refresh token específico
      // Por enquanto, revoga todos os tokens do usuário
      await prisma.refreshToken.updateMany({
        where: {
          userId: req.user!.id,
          revokedAt: null
        },
        data: {
          revokedAt: new Date()
        }
      });

      await logAudit(req, {
        action: AUDIT_ACTIONS.LOGOUT,
        entity: AUDIT_ENTITIES.USER,
        entityId: req.user!.id,
        meta: { email: req.user!.email }
      });

      logger.info(`User logged out: ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Logout successful'
      });
    } catch (error) {
      next(error);
    }
  }

  // Placeholder methods - implementação completa pode ser feita depois
  async inviteUser(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar convite de usuário
      res.json({
        success: false,
        message: 'User invitation not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async acceptInvite(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar aceitação de convite
      res.json({
        success: false,
        message: 'Invite acceptance not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar esqueci minha senha
      res.json({
        success: false,
        message: 'Password reset not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar reset de senha
      res.json({
        success: false,
        message: 'Password reset not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async setup2FA(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      
      // Gerar secret temporário
      const secret = authenticator.generateSecret();
      const otpauth = authenticator.keyuri(req.user!.email, 'Locadora System', secret);
      
      // Gerar QR Code
      const qrCode = await QRCode.toDataURL(otpauth);

      // TODO: Armazenar secret temporário (pode usar cache/session)
      
      res.json({
        success: true,
        data: {
          secret,
          qrCode,
          message: 'Scan the QR code with your authenticator app and verify with a code'
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async verify2FA(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar verificação e ativação do 2FA
      res.json({
        success: false,
        message: '2FA verification not fully implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async disable2FA(req: Request, res: Response, next: NextFunction) {
    try {
      // TODO: Implementar desativação do 2FA
      res.json({
        success: false,
        message: '2FA disable not fully implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }
}