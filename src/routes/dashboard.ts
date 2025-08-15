import { Router } from 'express';
import { DashboardController } from '../controllers/DashboardController';
import { authenticate } from '../middlewares/auth';

const router = Router();
const dashboardController = new DashboardController();

/**
 * @swagger
 * /api/dashboard/stats:
 *   get:
 *     summary: Get dashboard statistics
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard statistics retrieved successfully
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
 *                     customers:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                     products:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                         lowStock:
 *                           type: integer
 *                     orders:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: integer
 *                         active:
 *                           type: integer
 *                         overdue:
 *                           type: integer
 *                     contracts:
 *                       type: object
 *                       properties:
 *                         active:
 *                           type: integer
 *                     revenue:
 *                       type: object
 *                       properties:
 *                         total:
 *                           type: number
 *                         monthly:
 *                           type: number
 *                         yearly:
 *                           type: number
 *       401:
 *         description: Authentication required
 */
router.get('/stats', authenticate, dashboardController.getStats);

/**
 * @swagger
 * /api/dashboard/activity:
 *   get:
 *     summary: Get recent activity
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *     responses:
 *       200:
 *         description: Recent activity retrieved successfully
 *       401:
 *         description: Authentication required
 */
router.get('/activity', authenticate, dashboardController.getRecentActivity);

/**
 * @swagger
 * /api/dashboard/revenue-chart:
 *   get:
 *     summary: Get revenue chart data
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: period
 *         schema:
 *           type: string
 *           enum: [7days, 30days, 12months]
 *           default: 12months
 *     responses:
 *       200:
 *         description: Revenue chart data retrieved successfully
 *       401:
 *         description: Authentication required
 */
router.get('/revenue-chart', authenticate, dashboardController.getRevenueChart);

/**
 * @swagger
 * /api/dashboard/top-products:
 *   get:
 *     summary: Get top products by rental count
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *     responses:
 *       200:
 *         description: Top products retrieved successfully
 *       401:
 *         description: Authentication required
 */
router.get('/top-products', authenticate, dashboardController.getTopProducts);

/**
 * @swagger
 * /api/dashboard/top-customers:
 *   get:
 *     summary: Get top customers by spending
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 50
 *           default: 10
 *     responses:
 *       200:
 *         description: Top customers retrieved successfully
 *       401:
 *         description: Authentication required
 */
router.get('/top-customers', authenticate, dashboardController.getTopCustomers);

/**
 * @swagger
 * /api/dashboard/calendar:
 *   get:
 *     summary: Get calendar events (orders)
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: start
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: end
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Calendar events retrieved successfully
 *       400:
 *         description: Start and end dates are required
 *       401:
 *         description: Authentication required
 */
router.get('/calendar', authenticate, dashboardController.getCalendar);

/**
 * @swagger
 * /api/dashboard/alerts:
 *   get:
 *     summary: Get system alerts
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: System alerts retrieved successfully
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
 *                     overdue:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           type:
 *                             type: string
 *                           id:
 *                             type: string
 *                           message:
 *                             type: string
 *                           severity:
 *                             type: string
 *                     endingSoon:
 *                       type: array
 *                       items:
 *                         type: object
 *                     lowStock:
 *                       type: array
 *                       items:
 *                         type: object
 *                     pendingContracts:
 *                       type: array
 *                       items:
 *                         type: object
 *       401:
 *         description: Authentication required
 */
router.get('/alerts', authenticate, dashboardController.getAlerts);

export default router;