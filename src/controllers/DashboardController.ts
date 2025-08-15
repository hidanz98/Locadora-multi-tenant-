import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';

export class DashboardController {
  async getStats(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenant!.id;
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const startOfYear = new Date(now.getFullYear(), 0, 1);

      // Get basic counts
      const [
        totalCustomers,
        totalProducts,
        totalOrders,
        activeOrders,
        totalRevenue,
        monthlyRevenue,
        yearlyRevenue,
        activeContracts,
        overdueOrders,
        lowStockProducts
      ] = await Promise.all([
        // Total customers
        prisma.customer.count({
          where: { tenantId, isActive: true }
        }),

        // Total products
        prisma.product.count({
          where: { tenantId, isActive: true }
        }),

        // Total orders
        prisma.order.count({
          where: { tenantId }
        }),

        // Active orders
        prisma.order.count({
          where: {
            tenantId,
            status: { in: ['CONFIRMED', 'IN_PROGRESS'] }
          }
        }),

        // Total revenue (all time)
        prisma.order.aggregate({
          where: {
            tenantId,
            status: { not: 'CANCELLED' }
          },
          _sum: { totalAmount: true }
        }),

        // Monthly revenue
        prisma.order.aggregate({
          where: {
            tenantId,
            status: { not: 'CANCELLED' },
            createdAt: { gte: startOfMonth }
          },
          _sum: { totalAmount: true }
        }),

        // Yearly revenue
        prisma.order.aggregate({
          where: {
            tenantId,
            status: { not: 'CANCELLED' },
            createdAt: { gte: startOfYear }
          },
          _sum: { totalAmount: true }
        }),

        // Active contracts
        prisma.contract.count({
          where: {
            tenantId,
            status: 'ACTIVE'
          }
        }),

        // Overdue orders (end date passed but not completed)
        prisma.order.count({
          where: {
            tenantId,
            status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
            endDate: { lt: now }
          }
        }),

        // Low stock products (less than 2 available items)
        prisma.product.count({
          where: {
            tenantId,
            isActive: true,
            items: {
              none: {
                status: 'AVAILABLE'
              }
            }
          }
        })
      ]);

      const stats = {
        customers: {
          total: totalCustomers
        },
        products: {
          total: totalProducts,
          lowStock: lowStockProducts
        },
        orders: {
          total: totalOrders,
          active: activeOrders,
          overdue: overdueOrders
        },
        contracts: {
          active: activeContracts
        },
        revenue: {
          total: totalRevenue._sum.totalAmount || 0,
          monthly: monthlyRevenue._sum.totalAmount || 0,
          yearly: yearlyRevenue._sum.totalAmount || 0
        }
      };

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      next(error);
    }
  }

  async getRecentActivity(req: Request, res: Response, next: NextFunction) {
    try {
      const { limit = 10 } = req.query;
      const tenantId = req.tenant!.id;

      // Get recent orders
      const recentOrders = await prisma.order.findMany({
        where: { tenantId },
        include: {
          customer: {
            select: { name: true, document: true }
          },
          user: {
            select: { name: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit)
      });

      // Get recent contracts
      const recentContracts = await prisma.contract.findMany({
        where: { tenantId },
        include: {
          customer: {
            select: { name: true, document: true }
          },
          user: {
            select: { name: true }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: Number(limit)
      });

      // Get recent customers
      const recentCustomers = await prisma.customer.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: Number(limit)
      });

      res.json({
        success: true,
        data: {
          orders: recentOrders,
          contracts: recentContracts,
          customers: recentCustomers
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getRevenueChart(req: Request, res: Response, next: NextFunction) {
    try {
      const { period = '12months' } = req.query;
      const tenantId = req.tenant!.id;
      const now = new Date();

      let startDate: Date;
      let groupBy: string;

      switch (period) {
        case '7days':
          startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          groupBy = 'day';
          break;
        case '30days':
          startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          groupBy = 'day';
          break;
        case '12months':
        default:
          startDate = new Date(now.getFullYear() - 1, now.getMonth(), 1);
          groupBy = 'month';
          break;
      }

      // Get revenue data grouped by period
      const revenueData = await prisma.$queryRaw`
        SELECT 
          DATE_TRUNC(${groupBy}, "createdAt") as period,
          SUM("totalAmount") as revenue,
          COUNT(*) as orders
        FROM "orders" 
        WHERE "tenantId" = ${tenantId}
          AND "status" != 'CANCELLED'
          AND "createdAt" >= ${startDate}
        GROUP BY DATE_TRUNC(${groupBy}, "createdAt")
        ORDER BY period ASC
      ` as Array<{ period: Date; revenue: number; orders: number }>;

      res.json({
        success: true,
        data: revenueData.map(item => ({
          period: item.period,
          revenue: parseFloat(item.revenue.toString()),
          orders: parseInt(item.orders.toString())
        }))
      });
    } catch (error) {
      next(error);
    }
  }

  async getTopProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const { limit = 10 } = req.query;
      const tenantId = req.tenant!.id;

      const topProducts = await prisma.$queryRaw`
        SELECT 
          p.id,
          p.name,
          p.sku,
          p."dailyRate",
          COUNT(oi.id) as rental_count,
          SUM(oi."totalAmount") as total_revenue
        FROM "products" p
        JOIN "order_items" oi ON p.id = oi."productId"
        JOIN "orders" o ON oi."orderId" = o.id
        WHERE p."tenantId" = ${tenantId}
          AND o."status" != 'CANCELLED'
        GROUP BY p.id, p.name, p.sku, p."dailyRate"
        ORDER BY rental_count DESC, total_revenue DESC
        LIMIT ${Number(limit)}
      ` as Array<{
        id: string;
        name: string;
        sku: string;
        dailyRate: number;
        rental_count: number;
        total_revenue: number;
      }>;

      res.json({
        success: true,
        data: topProducts.map(product => ({
          id: product.id,
          name: product.name,
          sku: product.sku,
          dailyRate: parseFloat(product.dailyRate.toString()),
          rentalCount: parseInt(product.rental_count.toString()),
          totalRevenue: parseFloat(product.total_revenue.toString())
        }))
      });
    } catch (error) {
      next(error);
    }
  }

  async getTopCustomers(req: Request, res: Response, next: NextFunction) {
    try {
      const { limit = 10 } = req.query;
      const tenantId = req.tenant!.id;

      const topCustomers = await prisma.$queryRaw`
        SELECT 
          c.id,
          c.name,
          c.document,
          c.email,
          c.phone,
          COUNT(o.id) as order_count,
          SUM(o."totalAmount") as total_spent
        FROM "customers" c
        JOIN "orders" o ON c.id = o."customerId"
        WHERE c."tenantId" = ${tenantId}
          AND o."status" != 'CANCELLED'
        GROUP BY c.id, c.name, c.document, c.email, c.phone
        ORDER BY total_spent DESC, order_count DESC
        LIMIT ${Number(limit)}
      ` as Array<{
        id: string;
        name: string;
        document: string;
        email: string | null;
        phone: string;
        order_count: number;
        total_spent: number;
      }>;

      res.json({
        success: true,
        data: topCustomers.map(customer => ({
          id: customer.id,
          name: customer.name,
          document: customer.document,
          email: customer.email,
          phone: customer.phone,
          orderCount: parseInt(customer.order_count.toString()),
          totalSpent: parseFloat(customer.total_spent.toString())
        }))
      });
    } catch (error) {
      next(error);
    }
  }

  async getCalendar(req: Request, res: Response, next: NextFunction) {
    try {
      const { start, end } = req.query;
      const tenantId = req.tenant!.id;

      if (!start || !end) {
        throw new AppError('Start and end dates are required', 400, 'DATES_REQUIRED');
      }

      const startDate = new Date(String(start));
      const endDate = new Date(String(end));

      // Get orders that overlap with the requested period
      const orders = await prisma.order.findMany({
        where: {
          tenantId,
          status: { in: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] },
          OR: [
            {
              startDate: { lte: endDate },
              endDate: { gte: startDate }
            }
          ]
        },
        include: {
          customer: {
            select: { name: true, phone: true }
          },
          orderItems: {
            include: {
              product: {
                select: { name: true }
              }
            }
          }
        },
        orderBy: { startDate: 'asc' }
      });

      // Transform orders into calendar events
      const events = orders.map(order => ({
        id: order.id,
        title: `${order.customer.name} - ${order.orderNumber}`,
        start: order.startDate,
        end: order.endDate,
        status: order.status,
        customer: order.customer,
        products: order.orderItems.map(item => item.product.name),
        totalAmount: order.totalAmount
      }));

      res.json({
        success: true,
        data: events
      });
    } catch (error) {
      next(error);
    }
  }

  async getAlerts(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenant!.id;
      const now = new Date();
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const [
        overdueOrders,
        endingSoon,
        lowStockProducts,
        pendingContracts
      ] = await Promise.all([
        // Overdue orders
        prisma.order.findMany({
          where: {
            tenantId,
            status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
            endDate: { lt: now }
          },
          include: {
            customer: { select: { name: true, phone: true } }
          },
          orderBy: { endDate: 'asc' },
          take: 10
        }),

        // Orders ending soon (within 24 hours)
        prisma.order.findMany({
          where: {
            tenantId,
            status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
            endDate: {
              gte: now,
              lte: tomorrow
            }
          },
          include: {
            customer: { select: { name: true, phone: true } }
          },
          orderBy: { endDate: 'asc' },
          take: 10
        }),

        // Low stock products
        prisma.product.findMany({
          where: {
            tenantId,
            isActive: true,
            items: {
              none: {
                status: 'AVAILABLE'
              }
            }
          },
          select: {
            id: true,
            name: true,
            sku: true,
            _count: {
              select: { items: true }
            }
          },
          take: 10
        }),

        // Pending contracts (draft status)
        prisma.contract.findMany({
          where: {
            tenantId,
            status: 'DRAFT'
          },
          include: {
            customer: { select: { name: true } },
            order: { select: { orderNumber: true } }
          },
          orderBy: { createdAt: 'desc' },
          take: 10
        })
      ]);

      const alerts = {
        overdue: overdueOrders.map(order => ({
          type: 'overdue',
          id: order.id,
          message: `Order ${order.orderNumber} is overdue`,
          customer: order.customer.name,
          endDate: order.endDate,
          severity: 'high'
        })),

        endingSoon: endingSoon.map(order => ({
          type: 'ending_soon',
          id: order.id,
          message: `Order ${order.orderNumber} ends soon`,
          customer: order.customer.name,
          endDate: order.endDate,
          severity: 'medium'
        })),

        lowStock: lowStockProducts.map(product => ({
          type: 'low_stock',
          id: product.id,
          message: `Product ${product.name} is out of stock`,
          product: product.name,
          sku: product.sku,
          severity: 'medium'
        })),

        pendingContracts: pendingContracts.map(contract => ({
          type: 'pending_contract',
          id: contract.id,
          message: `Contract ${contract.contractNumber} is pending signature`,
          customer: contract.customer.name,
          order: contract.order.orderNumber,
          severity: 'low'
        }))
      };

      res.json({
        success: true,
        data: alerts
      });
    } catch (error) {
      next(error);
    }
  }
}
