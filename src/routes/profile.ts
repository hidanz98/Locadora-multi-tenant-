import { Router } from 'express';
import { ProfileController } from '../controllers/ProfileController';
import { requireAuth } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { updateProfileSchema, changePasswordSchema, toggle2FASchema } from '../utils/schemas';

const router = Router();
const profileController = new ProfileController();

/**
 * @swagger
 * /profile/me:
 *   get:
 *     summary: Get current user profile
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User profile retrieved successfully
 *       401:
 *         description: Authentication required
 */
router.get('/me', requireAuth, profileController.getProfile);

/**
 * @swagger
 * /profile/me:
 *   put:
 *     summary: Update current user profile
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *                 minLength: 2
 *               phone:
 *                 type: string
 *     responses:
 *       200:
 *         description: Profile updated successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Authentication required
 */
router.put('/me', 
  requireAuth, 
  validate(updateProfileSchema), 
  profileController.updateProfile
);

/**
 * @swagger
 * /profile/change-password:
 *   post:
 *     summary: Change user password
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - currentPassword
 *               - newPassword
 *             properties:
 *               currentPassword:
 *                 type: string
 *               newPassword:
 *                 type: string
 *                 minLength: 8
 *     responses:
 *       200:
 *         description: Password changed successfully
 *       400:
 *         description: Invalid current password or validation error
 *       401:
 *         description: Authentication required
 */
router.post('/change-password', 
  requireAuth, 
  validate(changePasswordSchema), 
  profileController.changePassword
);

/**
 * @swagger
 * /profile/toggle-2fa:
 *   post:
 *     summary: Toggle 2FA for current user
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - code
 *             properties:
 *               code:
 *                 type: string
 *                 length: 6
 *     responses:
 *       200:
 *         description: 2FA toggled successfully
 *       400:
 *         description: Invalid code or 2FA not configured
 *       401:
 *         description: Authentication required
 */
router.post('/toggle-2fa', 
  requireAuth, 
  validate(toggle2FASchema), 
  profileController.toggle2FA
);

/**
 * @swagger
 * /profile/sessions:
 *   get:
 *     summary: Get active sessions
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of active sessions
 *       401:
 *         description: Authentication required
 */
router.get('/sessions', requireAuth, profileController.getActiveSessions);

/**
 * @swagger
 * /profile/sessions/{sessionId}:
 *   delete:
 *     summary: Revoke specific session
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: sessionId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Session revoked successfully
 *       404:
 *         description: Session not found
 *       401:
 *         description: Authentication required
 */
router.delete('/sessions/:sessionId', requireAuth, profileController.revokeSession);

/**
 * @swagger
 * /profile/sessions/revoke-all:
 *   post:
 *     summary: Revoke all other sessions
 *     tags: [Profile]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: All other sessions revoked successfully
 *       401:
 *         description: Authentication required
 */
router.post('/sessions/revoke-all', requireAuth, profileController.revokeAllOtherSessions);

export default router;
