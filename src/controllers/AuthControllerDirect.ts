import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { directDb } from '../config/database-direct';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../config/jwt';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';

export class AuthControllerDirect {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;

      // Conectar ao banco
      await directDb.connect();

      // Buscar usuário
      const user = await directDb.findUserByEmail(email);

      if (!user) {
        await directDb.insertAuditLog({
          action: 'LOGIN_FAILED',
          entity: 'USER',
          entityId: undefined,
          meta: { email, reason: 'user_not_found_or_inactive' }
        });
        throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
      }

      // Verificar se o tenant está ativo (se não for MASTER)
      if (user.role !== 'MASTER' && user.tenant?.status !== 'ACTIVE') {
        await directDb.insertAuditLog({
          action: 'LOGIN_FAILED',
          entity: 'USER',
          entityId: user.id,
          meta: { email, reason: 'tenant_inactive' }
        });
        throw new AppError('Tenant is inactive', 403, 'TENANT_INACTIVE');
      }

      // Verificar senha
      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        await directDb.insertAuditLog({
          action: 'LOGIN_FAILED',
          entity: 'USER',
          entityId: user.id,
          meta: { email, reason: 'invalid_password' }
        });
        throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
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
      await directDb.createRefreshToken({
        id: tokenId,
        token: refreshToken,
        userId: user.id,
        expiresAt
      });

      // Atualizar último login
      await directDb.updateLastLogin(user.id);

      // Log de sucesso
      await directDb.insertAuditLog({
        action: 'LOGIN_SUCCESS',
        entity: 'USER',
        entityId: user.id,
        meta: { email },
        userId: user.id,
        tenantId: user.tenantId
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

      // Desconectar
      await directDb.disconnect();
    } catch (error) {
      await directDb.disconnect();
      next(error);
    }
  }

  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = req.body;

      // Verificar refresh token
      const payload = verifyRefreshToken(refreshToken);
      
      // Conectar ao banco
      await directDb.connect();

      // Buscar token no banco
      const storedToken = await directDb.findRefreshToken(payload.tokenId, refreshToken);

      if (!storedToken || storedToken.user.status !== 'ACTIVE' || storedToken.user.deletedAt) {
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

      // Desconectar
      await directDb.disconnect();
    } catch (error) {
      await directDb.disconnect();
      next(error);
    }
  }

  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      // Conectar ao banco
      await directDb.connect();

      // Revogar todos os tokens do usuário
      await directDb.revokeUserTokens(req.user!.id);

      await directDb.insertAuditLog({
        action: 'LOGOUT',
        entity: 'USER',
        entityId: req.user!.id,
        meta: { email: req.user!.email },
        userId: req.user!.id,
        tenantId: req.user!.tenantId
      });

      logger.info(`User logged out: ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Logout successful'
      });

      // Desconectar
      await directDb.disconnect();
    } catch (error) {
      await directDb.disconnect();
      next(error);
    }
  }

  // Placeholder methods
  async inviteUser(req: Request, res: Response, next: NextFunction) {
    try {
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
      res.json({
        success: false,
        message: '2FA setup not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async verify2FA(req: Request, res: Response, next: NextFunction) {
    try {
      res.json({
        success: false,
        message: '2FA verification not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }

  async disable2FA(req: Request, res: Response, next: NextFunction) {
    try {
      res.json({
        success: false,
        message: '2FA disable not implemented yet'
      });
    } catch (error) {
      next(error);
    }
  }
}
