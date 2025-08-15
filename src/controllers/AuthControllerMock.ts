import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../config/jwt';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';

// Mock data - dados em memória para demonstração
const mockUsers = [
  {
    id: '550e8400-e29b-41d4-a716-446655440000',
    email: 'otavioalmeida137@gmail.com',
    passwordHash: '$2b$10$zRhU0dA9B8Zo/jZu3TJS2.cKmj8eF/pGnQIK8GiqDiSOO0XJIxSgS', // Tavinho55@
    name: 'Master',
    phone: null,
    role: 'MASTER',
    status: 'ACTIVE',
    twoFAEnabled: false,
    twoFASecret: null,
    lastLoginAt: null as Date | null,
    createdAt: new Date('2025-01-01'),
    tenantId: null,
    tenant: null
  },
  {
    id: '550e8400-e29b-41d4-a716-446655440001',
    email: 'admin@bils.com',
    passwordHash: '$2b$10$8oJm1fOY.WUY6UPzz9HgB.3gffEGhVeoSF2kFUJgWOoujh8GvwXAe', // Admin@123
    name: 'Admin Bils',
    phone: null,
    role: 'LOCADORA_ADMIN',
    status: 'ACTIVE',
    twoFAEnabled: false,
    twoFASecret: null,
    lastLoginAt: null as Date | null,
    createdAt: new Date('2025-01-01'),
    tenantId: '550e8400-e29b-41d4-a716-446655440010',
    tenant: {
      id: '550e8400-e29b-41d4-a716-446655440010',
      name: "Bil's Cinema e Vídeo",
      slug: 'bils',
      status: 'ACTIVE'
    }
  }
];

const mockRefreshTokens = new Map<string, any>();
const mockAuditLogs: any[] = [];

export class AuthControllerMock {
  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = req.body;

      logger.info(`🔍 Mock login attempt for: ${email}`);

      // Buscar usuário no mock
      const user = mockUsers.find(u => u.email === email && u.status === 'ACTIVE');

      if (!user) {
        mockAuditLogs.push({
          action: 'LOGIN_FAILED',
          entity: 'USER',
          entityId: null,
          meta: { email, reason: 'user_not_found_or_inactive' },
          createdAt: new Date()
        });
        throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
      }

      // Verificar se o tenant está ativo (se não for MASTER)
      if (user.role !== 'MASTER' && user.tenant?.status !== 'ACTIVE') {
        mockAuditLogs.push({
          action: 'LOGIN_FAILED',
          entity: 'USER',
          entityId: user.id,
          meta: { email, reason: 'tenant_inactive' },
          createdAt: new Date()
        });
        throw new AppError('Tenant is inactive', 403, 'TENANT_INACTIVE');
      }

      // Verificar senha
      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        mockAuditLogs.push({
          action: 'LOGIN_FAILED',
          entity: 'USER',
          entityId: user.id,
          meta: { email, reason: 'invalid_password' },
          createdAt: new Date()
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

      // Salvar refresh token no mock
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 dias
      mockRefreshTokens.set(tokenId, {
        id: tokenId,
        token: refreshToken,
        userId: user.id,
        expiresAt,
        revokedAt: null,
        createdAt: new Date()
      });

      // Atualizar último login (mock)
      user.lastLoginAt = new Date();

      // Log de sucesso
      mockAuditLogs.push({
        action: 'LOGIN_SUCCESS',
        entity: 'USER',
        entityId: user.id,
        meta: { email },
        userId: user.id,
        tenantId: user.tenantId,
        createdAt: new Date()
      });

      logger.info(`✅ Mock login successful: ${email}`);

      res.json({
        success: true,
        message: 'Login successful (MOCK MODE)',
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
      
      // Buscar token no mock
      const storedToken = mockRefreshTokens.get(payload.tokenId);

      if (!storedToken || storedToken.token !== refreshToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
        throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
      }

      // Buscar usuário
      const user = mockUsers.find(u => u.id === payload.userId && u.status === 'ACTIVE');
      if (!user) {
        throw new AppError('Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
      }

      // Gerar novo access token
      const newAccessToken = generateAccessToken({
        userId: user.id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        tokenId: payload.tokenId
      });

      logger.info(`✅ Mock token refresh successful: ${user.email}`);

      res.json({
        success: true,
        message: 'Token refreshed successfully (MOCK MODE)',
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
      // Revogar todos os tokens do usuário (mock)
      for (const [tokenId, token] of mockRefreshTokens.entries()) {
        if (token.userId === req.user!.id && !token.revokedAt) {
          token.revokedAt = new Date();
        }
      }

      mockAuditLogs.push({
        action: 'LOGOUT',
        entity: 'USER',
        entityId: req.user!.id,
        meta: { email: req.user!.email },
        userId: req.user!.id,
        tenantId: req.user!.tenantId,
        createdAt: new Date()
      });

      logger.info(`✅ Mock logout successful: ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Logout successful (MOCK MODE)'
      });
    } catch (error) {
      next(error);
    }
  }

  // Placeholder methods
  async inviteUser(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: 'User invitation not implemented yet (MOCK MODE)'
    });
  }

  async acceptInvite(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: 'Invite acceptance not implemented yet (MOCK MODE)'
    });
  }

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: 'Password reset not implemented yet (MOCK MODE)'
    });
  }

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: 'Password reset not implemented yet (MOCK MODE)'
    });
  }

  async setup2FA(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: '2FA setup not implemented yet (MOCK MODE)'
    });
  }

  async verify2FA(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: '2FA verification not implemented yet (MOCK MODE)'
    });
  }

  async disable2FA(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: false,
      message: '2FA disable not implemented yet (MOCK MODE)'
    });
  }

  // Método para debug - listar audit logs
  async getAuditLogs(req: Request, res: Response, next: NextFunction) {
    res.json({
      success: true,
      message: 'Mock audit logs',
      data: mockAuditLogs.slice(-10) // últimos 10
    });
  }
}
