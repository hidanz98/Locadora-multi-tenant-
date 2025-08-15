import { Router } from 'express';
import { AuthControllerMock } from '../controllers/AuthControllerMock';
import { requireAuth, requireRole } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { 
  loginSchema, 
  refreshTokenSchema, 
  setup2FASchema, 
  disable2FASchema,
  inviteUserSchema,
  acceptInviteSchema,
  forgotPasswordSchema,
  resetPasswordSchema
} from '../utils/schemas';

const router = Router();
const authController = new AuthControllerMock();

/**
 * @swagger
 * components:
 *   schemas:
 *     LoginRequest:
 *       type: object
 *       required:
 *         - email
 *         - password
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *         password:
 *           type: string
 *           minLength: 6
 *         twoFactorCode:
 *           type: string
 *           length: 6
 *     LoginResponse:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *         data:
 *           type: object
 *           properties:
 *             accessToken:
 *               type: string
 *             refreshToken:
 *               type: string
 *             user:
 *               $ref: '#/components/schemas/User'
 *     RefreshTokenRequest:
 *       type: object
 *       required:
 *         - refreshToken
 *       properties:
 *         refreshToken:
 *           type: string
 */

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: User login
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/LoginResponse'
 *       400:
 *         description: Invalid credentials or validation error
 *       401:
 *         description: Authentication failed
 */
router.post('/login', validate(loginSchema), authController.login);

/**
 * @swagger
 * /api/auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RefreshTokenRequest'
 *     responses:
 *       200:
 *         description: Token refreshed successfully
 *       401:
 *         description: Invalid refresh token
 */
router.post('/refresh', validate(refreshTokenSchema), authController.refreshToken);

/**
 * @swagger
 * /api/auth/logout:
 *   post:
 *     summary: User logout
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Logout successful
 *       401:
 *         description: Authentication required
 */
router.post('/logout', requireAuth, authController.logout);

// Convites (MASTER e LOCADORA_ADMIN)
router.post('/invite', 
  requireAuth, 
  requireRole('MASTER', 'LOCADORA_ADMIN'),
  validate(inviteUserSchema), 
  authController.inviteUser
);

router.post('/accept-invite', 
  validate(acceptInviteSchema), 
  authController.acceptInvite
);

// Reset de senha
router.post('/forgot-password', 
  validate(forgotPasswordSchema), 
  authController.forgotPassword
);

router.post('/reset-password', 
  validate(resetPasswordSchema), 
  authController.resetPassword
);

/**
 * @swagger
 * /api/auth/2fa/setup:
 *   post:
 *     summary: Setup two-factor authentication
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: 2FA setup initiated
 *       401:
 *         description: Authentication required
 */
router.post('/2fa/setup', requireAuth, authController.setup2FA);
router.post('/2fa/verify', requireAuth, validate(setup2FASchema), authController.verify2FA);
router.post('/2fa/disable', requireAuth, validate(disable2FASchema), authController.disable2FA);

// Debug route - apenas para desenvolvimento
router.get('/debug/audit-logs', authController.getAuditLogs);

export default router;
