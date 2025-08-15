import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { ProductController } from '../controllers/ProductController';
import { authenticate, authorize } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { UserRole } from '@prisma/client';

const router = Router();
const productController = new ProductController();

/**
 * @swagger
 * components:
 *   schemas:
 *     Product:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         sku:
 *           type: string
 *         dailyRate:
 *           type: number
 *           format: decimal
 *         customRate:
 *           type: number
 *           format: decimal
 *         minRentalDays:
 *           type: integer
 *         maxRentalDays:
 *           type: integer
 *         requiresDeposit:
 *           type: boolean
 *         depositAmount:
 *           type: number
 *           format: decimal
 *         specifications:
 *           type: object
 *         images:
 *           type: array
 *           items:
 *             type: string
 *         isActive:
 *           type: boolean
 *         category:
 *           $ref: '#/components/schemas/Category'
 *         createdAt:
 *           type: string
 *           format: date-time
 *         updatedAt:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/products:
 *   get:
 *     summary: List all products
 *     tags: [Products]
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
 *       - in: query
 *         name: categoryId
 *         schema:
 *           type: string
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *     responses:
 *       200:
 *         description: Products retrieved successfully
 *       401:
 *         description: Authentication required
 */
router.get('/', [
  authenticate,
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
  query('search').optional().isString().trim(),
  query('categoryId').optional().isString(),
  query('isActive').optional().isBoolean().toBoolean(),
  validate
], productController.getAll);

/**
 * @swagger
 * /api/products/{id}:
 *   get:
 *     summary: Get product by ID
 *     tags: [Products]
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
 *         description: Product retrieved successfully
 *       404:
 *         description: Product not found
 *       401:
 *         description: Authentication required
 */
router.get('/:id', [
  authenticate,
  param('id').isString(),
  validate
], productController.getById);

/**
 * @swagger
 * /api/products:
 *   post:
 *     summary: Create a new product
 *     tags: [Products]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - sku
 *               - dailyRate
 *               - categoryId
 *             properties:
 *               name:
 *                 type: string
 *               description:
 *                 type: string
 *               sku:
 *                 type: string
 *               dailyRate:
 *                 type: number
 *                 format: decimal
 *               customRate:
 *                 type: number
 *                 format: decimal
 *               minRentalDays:
 *                 type: integer
 *                 minimum: 1
 *               maxRentalDays:
 *                 type: integer
 *               requiresDeposit:
 *                 type: boolean
 *               depositAmount:
 *                 type: number
 *                 format: decimal
 *               specifications:
 *                 type: object
 *               images:
 *                 type: array
 *                 items:
 *                   type: string
 *               categoryId:
 *                 type: string
 *     responses:
 *       201:
 *         description: Product created successfully
 *       400:
 *         description: Validation error
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions
 */
router.post('/', [
  authenticate,
  authorize([UserRole.MASTER, UserRole.ADMIN]),
  body('name').isString().isLength({ min: 1, max: 255 }).trim(),
  body('description').optional().isString().trim(),
  body('sku').isString().isLength({ min: 1, max: 50 }).trim(),
  body('dailyRate').isDecimal({ decimal_digits: '0,2' }).toFloat(),
  body('customRate').optional().isDecimal({ decimal_digits: '0,2' }).toFloat(),
  body('minRentalDays').optional().isInt({ min: 1 }).toInt(),
  body('maxRentalDays').optional().isInt({ min: 1 }).toInt(),
  body('requiresDeposit').optional().isBoolean().toBoolean(),
  body('depositAmount').optional().isDecimal({ decimal_digits: '0,2' }).toFloat(),
  body('specifications').optional().isObject(),
  body('images').optional().isArray(),
  body('categoryId').isString(),
  validate
], productController.create);

/**
 * @swagger
 * /api/products/{id}:
 *   put:
 *     summary: Update product
 *     tags: [Products]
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
 *               description:
 *                 type: string
 *               dailyRate:
 *                 type: number
 *                 format: decimal
 *               customRate:
 *                 type: number
 *                 format: decimal
 *               minRentalDays:
 *                 type: integer
 *                 minimum: 1
 *               maxRentalDays:
 *                 type: integer
 *               requiresDeposit:
 *                 type: boolean
 *               depositAmount:
 *                 type: number
 *                 format: decimal
 *               specifications:
 *                 type: object
 *               images:
 *                 type: array
 *                 items:
 *                   type: string
 *               categoryId:
 *                 type: string
 *               isActive:
 *                 type: boolean
 *     responses:
 *       200:
 *         description: Product updated successfully
 *       404:
 *         description: Product not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions
 */
router.put('/:id', [
  authenticate,
  authorize([UserRole.MASTER, UserRole.ADMIN]),
  param('id').isString(),
  body('name').optional().isString().isLength({ min: 1, max: 255 }).trim(),
  body('description').optional().isString().trim(),
  body('dailyRate').optional().isDecimal({ decimal_digits: '0,2' }).toFloat(),
  body('customRate').optional().isDecimal({ decimal_digits: '0,2' }).toFloat(),
  body('minRentalDays').optional().isInt({ min: 1 }).toInt(),
  body('maxRentalDays').optional().isInt({ min: 1 }).toInt(),
  body('requiresDeposit').optional().isBoolean().toBoolean(),
  body('depositAmount').optional().isDecimal({ decimal_digits: '0,2' }).toFloat(),
  body('specifications').optional().isObject(),
  body('images').optional().isArray(),
  body('categoryId').optional().isString(),
  body('isActive').optional().isBoolean().toBoolean(),
  validate
], productController.update);

/**
 * @swagger
 * /api/products/{id}:
 *   delete:
 *     summary: Delete product
 *     tags: [Products]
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
 *         description: Product deleted successfully
 *       404:
 *         description: Product not found
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Insufficient permissions
 */
router.delete('/:id', [
  authenticate,
  authorize([UserRole.MASTER, UserRole.ADMIN]),
  param('id').isString(),
  validate
], productController.delete);

/**
 * @swagger
 * /api/products/{id}/availability:
 *   get:
 *     summary: Check product availability
 *     tags: [Products]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: startDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Availability checked successfully
 *       404:
 *         description: Product not found
 *       401:
 *         description: Authentication required
 */
router.get('/:id/availability', [
  authenticate,
  param('id').isString(),
  query('startDate').isISO8601().toDate(),
  query('endDate').isISO8601().toDate(),
  validate
], productController.checkAvailability);

export default router;
