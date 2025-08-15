import { Router } from 'express';
import { StorefrontController } from '../controllers/StorefrontController';
import { tenantResolver } from '../middlewares/tenantResolver';
import { validate } from '../middlewares/validate';
import { storefrontProductsSchema, cartPriceSchema, checkoutSchema, idSchema } from '../utils/schemas';

const router = Router();
const storefrontController = new StorefrontController();

// Apply tenant resolver to all storefront routes
router.use(tenantResolver);

/**
 * @swagger
 * components:
 *   schemas:
 *     StorefrontProduct:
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
 *         images:
 *           type: array
 *           items:
 *             type: string
 *         category:
 *           type: object
 *           properties:
 *             id:
 *               type: string
 *             name:
 *               type: string
 *         availableItems:
 *           type: integer
 *         isAvailable:
 *           type: boolean
 *         availableQuantity:
 *           type: integer
 *     CartItem:
 *       type: object
 *       properties:
 *         productId:
 *           type: string
 *         quantity:
 *           type: integer
 *         startDate:
 *           type: string
 *           format: date-time
 *         endDate:
 *           type: string
 *           format: date-time
 *     CartCalculation:
 *       type: object
 *       properties:
 *         items:
 *           type: array
 *           items:
 *             type: object
 *         subtotal:
 *           type: number
 *         discount:
 *           type: number
 *         total:
 *           type: number
 *         totalDeposit:
 *           type: number
 *         coupon:
 *           type: object
 *           nullable: true
 *         summary:
 *           type: object
 */

/**
 * @swagger
 * /storefront/products:
 *   get:
 *     summary: Get products for storefront (public)
 *     tags: [Storefront]
 *     parameters:
 *       - in: header
 *         name: X-Tenant
 *         required: true
 *         schema:
 *           type: string
 *         description: Tenant identifier
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Filter by category name
 *       - in: query
 *         name: query
 *         schema:
 *           type: string
 *         description: Search query for product name/description
 *       - in: query
 *         name: availableFrom
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Check availability from this date
 *       - in: query
 *         name: availableTo
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Check availability until this date
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: size
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 12
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [name, price, created, popular]
 *           default: created
 *     responses:
 *       200:
 *         description: Products retrieved successfully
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
 *                     $ref: '#/components/schemas/StorefrontProduct'
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     size:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *                     hasNext:
 *                       type: boolean
 *                     hasPrev:
 *                       type: boolean
 *       400:
 *         description: Invalid parameters or tenant not found
 */
router.get('/products', validate(storefrontProductsSchema, 'query'), storefrontController.getProducts);

/**
 * @swagger
 * /storefront/products/{id}:
 *   get:
 *     summary: Get product details for storefront (public)
 *     tags: [Storefront]
 *     parameters:
 *       - in: header
 *         name: X-Tenant
 *         required: true
 *         schema:
 *           type: string
 *         description: Tenant identifier
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Product ID
 *     responses:
 *       200:
 *         description: Product details retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   allOf:
 *                     - $ref: '#/components/schemas/StorefrontProduct'
 *                     - type: object
 *                       properties:
 *                         specifications:
 *                           type: object
 *                         availableItems:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               id:
 *                                 type: string
 *                               serialNumber:
 *                                 type: string
 *                               condition:
 *                                 type: string
 *                         variants:
 *                           type: array
 *                           items:
 *                             type: object
 *       404:
 *         description: Product not found
 */
router.get('/products/:id', validate(idSchema, 'params'), storefrontController.getProductById);

/**
 * @swagger
 * /storefront/cart/price:
 *   post:
 *     summary: Calculate cart price with availability check (public)
 *     tags: [Storefront]
 *     parameters:
 *       - in: header
 *         name: X-Tenant
 *         required: true
 *         schema:
 *           type: string
 *         description: Tenant identifier
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - items
 *             properties:
 *               items:
 *                 type: array
 *                 minItems: 1
 *                 items:
 *                   $ref: '#/components/schemas/CartItem'
 *               couponCode:
 *                 type: string
 *                 description: Optional coupon code for discount
 *           example:
 *             items:
 *               - productId: "clp123abc"
 *                 quantity: 2
 *                 startDate: "2024-01-15T00:00:00Z"
 *                 endDate: "2024-01-18T00:00:00Z"
 *             couponCode: "SAVE10"
 *     responses:
 *       200:
 *         description: Cart price calculated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/CartCalculation'
 *       400:
 *         description: Invalid items or products not available
 *       404:
 *         description: Some products not found
 */
router.post('/cart/price', validate(cartPriceSchema), storefrontController.calculateCartPrice);

/**
 * @swagger
 * /storefront/checkout:
 *   post:
 *     summary: Create order from storefront (public)
 *     tags: [Storefront]
 *     parameters:
 *       - in: header
 *         name: X-Tenant
 *         required: true
 *         schema:
 *           type: string
 *         description: Tenant identifier
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - customer
 *               - items
 *             properties:
 *               customer:
 *                 type: object
 *                 required:
 *                   - name
 *                   - email
 *                   - phone
 *                   - document
 *                   - address
 *                 properties:
 *                   name:
 *                     type: string
 *                     minLength: 2
 *                   email:
 *                     type: string
 *                     format: email
 *                   phone:
 *                     type: string
 *                     minLength: 10
 *                   document:
 *                     type: string
 *                     minLength: 11
 *                   address:
 *                     type: object
 *                     required:
 *                       - street
 *                       - number
 *                       - neighborhood
 *                       - city
 *                       - state
 *                       - zipCode
 *                     properties:
 *                       street:
 *                         type: string
 *                       number:
 *                         type: string
 *                       complement:
 *                         type: string
 *                       neighborhood:
 *                         type: string
 *                       city:
 *                         type: string
 *                       state:
 *                         type: string
 *                       zipCode:
 *                         type: string
 *                       country:
 *                         type: string
 *                         default: Brazil
 *               items:
 *                 type: array
 *                 minItems: 1
 *                 items:
 *                   type: object
 *                   required:
 *                     - productId
 *                     - quantity
 *                     - startDate
 *                     - endDate
 *                   properties:
 *                     productId:
 *                       type: string
 *                     serialNumber:
 *                       type: string
 *                       description: Optional specific item serial number
 *                     quantity:
 *                       type: integer
 *                       minimum: 1
 *                     startDate:
 *                       type: string
 *                       format: date-time
 *                     endDate:
 *                       type: string
 *                       format: date-time
 *               couponCode:
 *                 type: string
 *                 description: Optional coupon code for discount
 *               notes:
 *                 type: string
 *                 description: Additional notes for the order
 *           example:
 *             customer:
 *               name: "João Silva"
 *               email: "joao@email.com"
 *               phone: "+55 11 99999-9999"
 *               document: "12345678901"
 *               address:
 *                 street: "Rua das Flores"
 *                 number: "123"
 *                 complement: "Apt 45"
 *                 neighborhood: "Centro"
 *                 city: "São Paulo"
 *                 state: "SP"
 *                 zipCode: "01234-567"
 *                 country: "Brazil"
 *             items:
 *               - productId: "clp123abc"
 *                 quantity: 1
 *                 startDate: "2024-01-15T00:00:00Z"
 *                 endDate: "2024-01-18T00:00:00Z"
 *             couponCode: "WELCOME10"
 *             notes: "Entrega urgente"
 *     responses:
 *       201:
 *         description: Order created successfully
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
 *                     orderId:
 *                       type: string
 *                     orderNumber:
 *                       type: string
 *                     contractId:
 *                       type: string
 *                       nullable: true
 *                     customer:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         name:
 *                           type: string
 *                         email:
 *                           type: string
 *                     items:
 *                       type: integer
 *                     total:
 *                       type: number
 *                     discount:
 *                       type: number
 *                     status:
 *                       type: string
 *                 message:
 *                   type: string
 *       400:
 *         description: Validation error or items not available
 *       404:
 *         description: Some products not found
 */
router.post('/checkout', validate(checkoutSchema), storefrontController.checkout);

export default router;
