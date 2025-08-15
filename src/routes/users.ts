import { Router } from 'express';
import { UserController } from '../controllers/UserController';
import { requireAuth, requireRole, requireTenantMatch } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { createUserSchema, updateUserSchema, paginationSchema } from '../utils/schemas';

const router = Router();
const userController = new UserController();

/**
 * @swagger
 * /users:
 *   get:
 *     summary: List users
 *     description: MASTER sees all users, others see only from their tenant
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/XTenant'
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
 *         name: role
 *         schema:
 *           type: string
 *           enum: [MASTER, LOCADORA_ADMIN, LOCADORA_STAFF, CLIENTE]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ACTIVE, INVITED, SUSPENDED]
 *     responses:
 *       200:
 *         description: List of users
 *       403:
 *         description: Insufficient permissions
 */
router.get('/', 
  requireAuth, 
  requireTenantMatch,
  userController.listUsers
);

/**
 * @swagger
 * /users:
 *   post:
 *     summary: Create user
 *     description: MASTER can create any user, LOCADORA_ADMIN can create STAFF/CLIENTE for their tenant
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/XTenant'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *               - name
 *             properties:
 *               email:
 *                 type: string
 *                 format: email
 *               password:
 *                 type: string
 *                 minLength: 8
 *               name:
 *                 type: string
 *                 minLength: 2
 *               phone:
 *                 type: string
 *               role:
 *                 type: string
 *                 enum: [MASTER, LOCADORA_ADMIN, LOCADORA_STAFF, CLIENTE]
 *                 default: CLIENTE
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, INVITED, SUSPENDED]
 *                 default: ACTIVE
 *     responses:
 *       201:
 *         description: User created successfully
 *       400:
 *         description: Validation error or user already exists
 *       403:
 *         description: Insufficient permissions
 */
router.post('/', 
  requireAuth, 
  requireRole('MASTER', 'LOCADORA_ADMIN'),
  validate(createUserSchema), 
  userController.createUser
);

/**
 * @swagger
 * /users/{id}:
 *   get:
 *     summary: Get user by ID
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/XTenant'
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User details
 *       404:
 *         description: User not found
 *       403:
 *         description: Insufficient permissions
 */
router.get('/:id', 
  requireAuth, 
  requireTenantMatch,
  userController.getUser
);

/**
 * @swagger
 * /users/{id}:
 *   put:
 *     summary: Update user
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/XTenant'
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
 *               email:
 *                 type: string
 *                 format: email
 *               name:
 *                 type: string
 *                 minLength: 2
 *               phone:
 *                 type: string
 *               role:
 *                 type: string
 *                 enum: [MASTER, LOCADORA_ADMIN, LOCADORA_STAFF, CLIENTE]
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, INVITED, SUSPENDED]
 *     responses:
 *       200:
 *         description: User updated successfully
 *       404:
 *         description: User not found
 *       403:
 *         description: Insufficient permissions
 */
router.put('/:id', 
  requireAuth, 
  requireRole('MASTER', 'LOCADORA_ADMIN'),
  requireTenantMatch,
  validate(updateUserSchema), 
  userController.updateUser
);

/**
 * @swagger
 * /users/{id}:
 *   delete:
 *     summary: Delete user
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/XTenant'
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: User deleted successfully
 *       404:
 *         description: User not found
 *       403:
 *         description: Insufficient permissions
 */
router.delete('/:id', 
  requireAuth, 
  requireRole('MASTER', 'LOCADORA_ADMIN'),
  requireTenantMatch,
  userController.deleteUser
);

/**
 * @swagger
 * /users/{id}/toggle-2fa:
 *   patch:
 *     summary: Toggle user 2FA
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - $ref: '#/components/parameters/XTenant'
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: 2FA toggled successfully
 *       404:
 *         description: User not found
 *       403:
 *         description: Insufficient permissions
 */
router.patch('/:id/toggle-2fa', 
  requireAuth, 
  requireRole('MASTER', 'LOCADORA_ADMIN'),
  requireTenantMatch,
  userController.toggle2FA
);

export default router;