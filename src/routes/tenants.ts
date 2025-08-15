import { Router } from 'express';
import { TenantController } from '../controllers/TenantController';
import { requireAuth, requireRole } from '../middlewares/auth';
import { validate } from '../middlewares/validate';
import { createTenantSchema, updateTenantSchema, paginationSchema } from '../utils/schemas';

const router = Router();
const tenantController = new TenantController();

/**
 * @swagger
 * /tenants:
 *   post:
 *     summary: Create new tenant (MASTER only)
 *     tags: [Tenants]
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
 *               - slug
 *             properties:
 *               name:
 *                 type: string
 *                 example: "Nova Locadora"
 *               slug:
 *                 type: string
 *                 example: "nova-locadora"
 *               plan:
 *                 type: string
 *                 enum: [BASIC, PREMIUM, SUPER_PREMIUM, MASTER_CONTROL]
 *                 default: BASIC
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, SUSPENDED]
 *                 default: ACTIVE
 *     responses:
 *       201:
 *         description: Tenant created successfully
 *       400:
 *         description: Validation error or tenant already exists
 *       403:
 *         description: Insufficient permissions
 */
router.post('/', 
  requireAuth, 
  requireRole('MASTER'),
  validate(createTenantSchema), 
  tenantController.createTenant
);

/**
 * @swagger
 * /tenants:
 *   get:
 *     summary: List tenants (MASTER only)
 *     tags: [Tenants]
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
 *         name: plan
 *         schema:
 *           type: string
 *           enum: [BASIC, PREMIUM, SUPER_PREMIUM, MASTER_CONTROL]
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [ACTIVE, SUSPENDED]
 *     responses:
 *       200:
 *         description: List of tenants
 *       403:
 *         description: Insufficient permissions
 */
router.get('/', 
  requireAuth, 
  requireRole('MASTER'),
  tenantController.listTenants
);

/**
 * @swagger
 * /tenants/stats:
 *   get:
 *     summary: Get tenant statistics (MASTER only)
 *     tags: [Tenants]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Tenant statistics
 *       403:
 *         description: Insufficient permissions
 */
router.get('/stats', 
  requireAuth, 
  requireRole('MASTER'),
  tenantController.getTenantStats
);

/**
 * @swagger
 * /tenants/{id}:
 *   get:
 *     summary: Get tenant by ID (MASTER only)
 *     tags: [Tenants]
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
 *         description: Tenant details
 *       404:
 *         description: Tenant not found
 *       403:
 *         description: Insufficient permissions
 */
router.get('/:id', 
  requireAuth, 
  requireRole('MASTER'),
  tenantController.getTenant
);

/**
 * @swagger
 * /tenants/{id}:
 *   put:
 *     summary: Update tenant (MASTER only)
 *     tags: [Tenants]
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
 *               plan:
 *                 type: string
 *                 enum: [BASIC, PREMIUM, SUPER_PREMIUM, MASTER_CONTROL]
 *               status:
 *                 type: string
 *                 enum: [ACTIVE, SUSPENDED]
 *     responses:
 *       200:
 *         description: Tenant updated successfully
 *       404:
 *         description: Tenant not found
 *       403:
 *         description: Insufficient permissions
 */
router.put('/:id', 
  requireAuth, 
  requireRole('MASTER'),
  validate(updateTenantSchema), 
  tenantController.updateTenant
);

/**
 * @swagger
 * /tenants/{id}:
 *   delete:
 *     summary: Delete tenant (MASTER only)
 *     tags: [Tenants]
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
 *         description: Tenant deleted successfully
 *       404:
 *         description: Tenant not found
 *       403:
 *         description: Insufficient permissions
 */
router.delete('/:id', 
  requireAuth, 
  requireRole('MASTER'),
  tenantController.deleteTenant
);

/**
 * @swagger
 * /tenants/{id}/toggle-status:
 *   patch:
 *     summary: Toggle tenant status (MASTER only)
 *     tags: [Tenants]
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
 *         description: Tenant status toggled successfully
 *       404:
 *         description: Tenant not found
 *       403:
 *         description: Insufficient permissions
 */
router.patch('/:id/toggle-status', 
  requireAuth, 
  requireRole('MASTER'),
  tenantController.toggleTenantStatus
);

export default router;
