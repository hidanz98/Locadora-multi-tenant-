import { Router } from 'express';
import { CouponController } from '../controllers/CouponController';
import { authenticate, authorize } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { createCouponSchema, updateCouponSchema, paginationSchema, idSchema } from '../utils/schemas';
import { UserRole } from '@prisma/client';

const router = Router();
const couponController = new CouponController();

// All coupon routes require authentication
router.use(authenticate);

/**
 * @swagger
 * components:
 *   schemas:
 *     Coupon:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         code:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         type:
 *           type: string
 *           enum: [PERCENTAGE, FIXED_AMOUNT]
 *         value:
 *           type: number
 *           format: decimal
 *         minAmount:
 *           type: number
 *           format: decimal
 *           nullable: true
 *         maxDiscount:
 *           type: number
 *           format: decimal
 *           nullable: true
 *         usageLimit:
 *           type: integer
 *           nullable: true
 *         usageCount:
 *           type: integer
 *         validFrom:
 *           type: string
 *           format: date-time
 *         validTo:
 *           type: string
 *           format: date-time
 *         isActive:
 *           type: boolean
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/coupons:
 *   get:
 *     summary: Get all coupons
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by code or name
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *         description: Filter by active status
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *           enum: [PERCENTAGE, FIXED_AMOUNT]
 *         description: Filter by coupon type
 *       - in: query
 *         name: sortBy
 *         schema:
 *           type: string
 *           default: createdAt
 *       - in: query
 *         name: sortOrder
 *         schema:
 *           type: string
 *           enum: [asc, desc]
 *           default: desc
 *     responses:
 *       200:
 *         description: Coupons retrieved successfully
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
 *                     $ref: '#/components/schemas/Coupon'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 */
router.get('/', validate(paginationSchema, 'query'), couponController.getAll);

/**
 * @swagger
 * /api/coupons/active:
 *   get:
 *     summary: Get all active coupons
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Active coupons retrieved successfully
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
 *                     $ref: '#/components/schemas/Coupon'
 */
router.get('/active', couponController.getActive);

/**
 * @swagger
 * /api/coupons/generate-code:
 *   post:
 *     summary: Generate coupon code (Admin/Master only)
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               prefix:
 *                 type: string
 *                 default: SAVE
 *           example:
 *             prefix: "WELCOME"
 *     responses:
 *       200:
 *         description: Code generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     code:
 *                       type: string
 */
router.post('/generate-code', authorize([UserRole.MASTER, UserRole.ADMIN]), couponController.generateCode);

/**
 * @swagger
 * /api/coupons/{id}:
 *   get:
 *     summary: Get coupon by ID
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Coupon retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/Coupon'
 *       404:
 *         description: Coupon not found
 */
router.get('/:id', validate(idSchema, 'params'), couponController.getById);

/**
 * @swagger
 * /api/coupons:
 *   post:
 *     summary: Create new coupon (Admin/Master only)
 *     tags: [Coupons]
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
 *               - name
 *               - type
 *               - value
 *               - validFrom
 *               - validTo
 *             properties:
 *               code:
 *                 type: string
 *                 minLength: 3
 *                 maxLength: 20
 *               name:
 *                 type: string
 *                 minLength: 2
 *               description:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [PERCENTAGE, FIXED_AMOUNT]
 *               value:
 *                 type: number
 *                 minimum: 0.01
 *               minAmount:
 *                 type: number
 *                 minimum: 0.01
 *               maxDiscount:
 *                 type: number
 *                 minimum: 0.01
 *               usageLimit:
 *                 type: integer
 *                 minimum: 1
 *               validFrom:
 *                 type: string
 *                 format: date-time
 *               validTo:
 *                 type: string
 *                 format: date-time
 *               isActive:
 *                 type: boolean
 *                 default: true
 *           example:
 *             code: "SAVE20"
 *             name: "Desconto de R$ 20"
 *             description: "R$ 20 de desconto em pedidos acima de R$ 100"
 *             type: "FIXED_AMOUNT"
 *             value: 20
 *             minAmount: 100
 *             usageLimit: 50
 *             validFrom: "2024-01-01T00:00:00Z"
 *             validTo: "2024-12-31T23:59:59Z"
 *             isActive: true
 *     responses:
 *       201:
 *         description: Coupon created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/Coupon'
 *                 message:
 *                   type: string
 *       400:
 *         description: Validation error or coupon code already exists
 */
router.post('/', authorize([UserRole.MASTER, UserRole.ADMIN]), validate(createCouponSchema), couponController.create);

/**
 * @swagger
 * /api/coupons/{id}:
 *   put:
 *     summary: Update coupon (Admin/Master only)
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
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
 *               description:
 *                 type: string
 *               type:
 *                 type: string
 *                 enum: [PERCENTAGE, FIXED_AMOUNT]
 *               value:
 *                 type: number
 *                 minimum: 0.01
 *               minAmount:
 *                 type: number
 *                 minimum: 0.01
 *               maxDiscount:
 *                 type: number
 *                 minimum: 0.01
 *               usageLimit:
 *                 type: integer
 *                 minimum: 1
 *               validFrom:
 *                 type: string
 *                 format: date-time
 *               validTo:
 *                 type: string
 *                 format: date-time
 *               isActive:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Coupon updated successfully
 *       404:
 *         description: Coupon not found
 */
router.put('/:id', authorize([UserRole.MASTER, UserRole.ADMIN]), validate(idSchema, 'params'), validate(updateCouponSchema), couponController.update);

/**
 * @swagger
 * /api/coupons/{id}:
 *   delete:
 *     summary: Delete coupon (Admin/Master only)
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Coupon deleted successfully
 *       404:
 *         description: Coupon not found
 */
router.delete('/:id', authorize([UserRole.MASTER, UserRole.ADMIN]), validate(idSchema, 'params'), couponController.delete);

/**
 * @swagger
 * /api/coupons/{code}/validate:
 *   get:
 *     summary: Validate coupon code
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Coupon code to validate
 *       - in: query
 *         name: amount
 *         schema:
 *           type: number
 *         description: Order amount to validate minimum requirements
 *     responses:
 *       200:
 *         description: Coupon validation result
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     isValid:
 *                       type: boolean
 *                     reason:
 *                       type: string
 *                       nullable: true
 *                     coupon:
 *                       type: object
 *                       nullable: true
 *                       properties:
 *                         code:
 *                           type: string
 *                         name:
 *                           type: string
 *                         type:
 *                           type: string
 *                         value:
 *                           type: number
 *                         minAmount:
 *                           type: number
 *                         maxDiscount:
 *                           type: number
 */
router.get('/:code/validate', couponController.validate);

/**
 * @swagger
 * /api/coupons/{id}/stats:
 *   get:
 *     summary: Get coupon statistics (Admin/Master only)
 *     tags: [Coupons]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Coupon statistics retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     coupon:
 *                       $ref: '#/components/schemas/Coupon'
 *                     usageRate:
 *                       type: number
 *                       description: Usage percentage (0-100)
 *                     remainingUses:
 *                       type: integer
 *                       nullable: true
 *                       description: Remaining uses (null if unlimited)
 *                     totalDiscount:
 *                       type: number
 *                       description: Estimated total discount given
 *       404:
 *         description: Coupon not found
 */
router.get('/:id/stats', authorize([UserRole.MASTER, UserRole.ADMIN]), validate(idSchema, 'params'), couponController.getStats);

export default router;
