import { Router } from 'express';
import { AppearanceController } from '../controllers/AppearanceController';
import { authenticate, authorize } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { appearanceSettingsSchema, idSchema } from '../utils/schemas';
import { UserRole } from '@prisma/client';

const router = Router();
const appearanceController = new AppearanceController();

/**
 * @swagger
 * components:
 *   schemas:
 *     AppearanceSettings:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         colors:
 *           type: object
 *           properties:
 *             primary:
 *               type: string
 *               pattern: '^#[0-9A-Fa-f]{6}$'
 *               example: '#3B82F6'
 *             secondary:
 *               type: string
 *               pattern: '^#[0-9A-Fa-f]{6}$'
 *               example: '#10B981'
 *             background:
 *               type: string
 *               pattern: '^#[0-9A-Fa-f]{6}$'
 *               example: '#FFFFFF'
 *             text:
 *               type: string
 *               pattern: '^#[0-9A-Fa-f]{6}$'
 *               example: '#1F2937'
 *         logoUrl:
 *           type: string
 *           format: uri
 *           nullable: true
 *         faviconUrl:
 *           type: string
 *           format: uri
 *           nullable: true
 *         banners:
 *           type: array
 *           maxItems: 5
 *           items:
 *             type: object
 *             properties:
 *               title:
 *                 type: string
 *               subtitle:
 *                 type: string
 *               imageUrl:
 *                 type: string
 *                 format: uri
 *               ctaText:
 *                 type: string
 *               ctaLink:
 *                 type: string
 *                 format: uri
 *         layout:
 *           type: object
 *           properties:
 *             gridColumns:
 *               type: integer
 *               minimum: 2
 *               maximum: 6
 *               default: 3
 *             showPromotions:
 *               type: boolean
 *               default: true
 *             showTestimonials:
 *               type: boolean
 *               default: true
 *         customCss:
 *           type: string
 *           maxLength: 10000
 *           nullable: true
 *         updatedAt:
 *           type: string
 *           format: date-time
 *     AppearanceTemplate:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         colors:
 *           $ref: '#/components/schemas/AppearanceSettings/properties/colors'
 *         layout:
 *           $ref: '#/components/schemas/AppearanceSettings/properties/layout'
 */

/**
 * @swagger
 * /config/appearance:
 *   get:
 *     summary: Get appearance settings for tenant
 *     tags: [Configuration]
 *     parameters:
 *       - in: header
 *         name: X-Tenant
 *         required: true
 *         schema:
 *           type: string
 *         description: Tenant identifier (can be used without authentication for public access)
 *     responses:
 *       200:
 *         description: Appearance settings retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/AppearanceSettings'
 *       400:
 *         description: Tenant not found
 *       404:
 *         description: Appearance settings not found (returns default settings)
 */
router.get('/appearance', appearanceController.getAppearanceSettings);

/**
 * @swagger
 * /config/appearance:
 *   put:
 *     summary: Update appearance settings (Admin only)
 *     tags: [Configuration]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - colors
 *               - layout
 *             properties:
 *               colors:
 *                 type: object
 *                 required:
 *                   - primary
 *                   - secondary
 *                   - background
 *                   - text
 *                 properties:
 *                   primary:
 *                     type: string
 *                     pattern: '^#[0-9A-Fa-f]{6}$'
 *                     example: '#3B82F6'
 *                   secondary:
 *                     type: string
 *                     pattern: '^#[0-9A-Fa-f]{6}$'
 *                     example: '#10B981'
 *                   background:
 *                     type: string
 *                     pattern: '^#[0-9A-Fa-f]{6}$'
 *                     example: '#FFFFFF'
 *                   text:
 *                     type: string
 *                     pattern: '^#[0-9A-Fa-f]{6}$'
 *                     example: '#1F2937'
 *               logoUrl:
 *                 type: string
 *                 format: uri
 *                 nullable: true
 *               faviconUrl:
 *                 type: string
 *                 format: uri
 *                 nullable: true
 *               banners:
 *                 type: array
 *                 maxItems: 5
 *                 items:
 *                   type: object
 *                   required:
 *                     - title
 *                     - imageUrl
 *                   properties:
 *                     title:
 *                       type: string
 *                       minLength: 1
 *                     subtitle:
 *                       type: string
 *                     imageUrl:
 *                       type: string
 *                       format: uri
 *                     ctaText:
 *                       type: string
 *                     ctaLink:
 *                       type: string
 *                       format: uri
 *               layout:
 *                 type: object
 *                 properties:
 *                   gridColumns:
 *                     type: integer
 *                     minimum: 2
 *                     maximum: 6
 *                     default: 3
 *                   showPromotions:
 *                     type: boolean
 *                     default: true
 *                   showTestimonials:
 *                     type: boolean
 *                     default: true
 *               customCss:
 *                 type: string
 *                 maxLength: 10000
 *           example:
 *             colors:
 *               primary: '#3B82F6'
 *               secondary: '#10B981'
 *               background: '#FFFFFF'
 *               text: '#1F2937'
 *             logoUrl: 'https://example.com/logo.png'
 *             faviconUrl: 'https://example.com/favicon.ico'
 *             banners:
 *               - title: 'Alugue Equipamentos de Qualidade'
 *                 subtitle: 'Os melhores preços da região'
 *                 imageUrl: 'https://example.com/banner1.jpg'
 *                 ctaText: 'Ver Produtos'
 *                 ctaLink: '/products'
 *             layout:
 *               gridColumns: 3
 *               showPromotions: true
 *               showTestimonials: true
 *             customCss: '.custom-header { background: linear-gradient(45deg, #3B82F6, #10B981); }'
 *     responses:
 *       200:
 *         description: Appearance settings updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/AppearanceSettings'
 *                 message:
 *                   type: string
 *       400:
 *         description: Validation error
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions (Admin required)
 */
router.put('/appearance', authenticate, authorize([UserRole.MASTER, UserRole.ADMIN]), validate(appearanceSettingsSchema), appearanceController.updateAppearanceSettings);

/**
 * @swagger
 * /config/appearance/reset:
 *   post:
 *     summary: Reset appearance settings to default (Admin only)
 *     tags: [Configuration]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Appearance settings reset successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/AppearanceSettings'
 *                 message:
 *                   type: string
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions (Admin required)
 */
router.post('/appearance/reset', authenticate, authorize([UserRole.MASTER, UserRole.ADMIN]), appearanceController.resetAppearanceSettings);

/**
 * @swagger
 * /config/appearance/preview:
 *   post:
 *     summary: Preview appearance settings without saving (Admin only)
 *     tags: [Configuration]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AppearanceSettings'
 *     responses:
 *       200:
 *         description: Preview generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   allOf:
 *                     - $ref: '#/components/schemas/AppearanceSettings'
 *                     - type: object
 *                       properties:
 *                         isPreview:
 *                           type: boolean
 *                         previewedAt:
 *                           type: string
 *                           format: date-time
 *                 message:
 *                   type: string
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions (Admin required)
 */
router.post('/appearance/preview', authenticate, authorize([UserRole.MASTER, UserRole.ADMIN]), appearanceController.previewAppearanceSettings);

/**
 * @swagger
 * /config/appearance/templates:
 *   get:
 *     summary: Get available appearance templates (Admin only)
 *     tags: [Configuration]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Templates retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AppearanceTemplate'
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions (Admin required)
 */
router.get('/appearance/templates', authenticate, authorize([UserRole.MASTER, UserRole.ADMIN]), appearanceController.getAppearanceTemplates);

/**
 * @swagger
 * /config/appearance/templates/{templateId}/apply:
 *   post:
 *     summary: Apply appearance template (Admin only)
 *     tags: [Configuration]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: templateId
 *         required: true
 *         schema:
 *           type: string
 *           enum: [modern, dark, minimal, vibrant, professional]
 *         description: Template ID to apply
 *     responses:
 *       200:
 *         description: Template applied successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/AppearanceSettings'
 *                 message:
 *                   type: string
 *       404:
 *         description: Template not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions (Admin required)
 */
router.post('/appearance/templates/:templateId/apply', authenticate, authorize([UserRole.MASTER, UserRole.ADMIN]), appearanceController.applyTemplate);

export default router;
