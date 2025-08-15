import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';

export class CustomerController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        isActive,
        sortBy = 'createdAt',
        sortOrder = 'desc'
      } = req.query;

      const skip = (Number(page) - 1) * Number(limit);
      const take = Number(limit);

      // Build where clause
      const where: any = {
        tenantId: req.tenant!.id
      };

      if (search) {
        where.OR = [
          { name: { contains: String(search), mode: 'insensitive' } },
          { email: { contains: String(search), mode: 'insensitive' } },
          { phone: { contains: String(search), mode: 'insensitive' } },
          { document: { contains: String(search), mode: 'insensitive' } }
        ];
      }

      if (isActive !== undefined) {
        where.isActive = Boolean(isActive);
      }

      // Get customers with pagination
      const [customers, total] = await Promise.all([
        prisma.customer.findMany({
          where,
          skip,
          take,
          include: {
            _count: {
              select: {
                orders: true,
                contracts: true
              }
            }
          },
          orderBy: { [String(sortBy)]: sortOrder }
        }),
        prisma.customer.count({ where })
      ]);

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: customers,
        pagination: {
          page: Number(page),
          limit: take,
          total,
          totalPages,
          hasNext: Number(page) < totalPages,
          hasPrev: Number(page) > 1
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const customer = await prisma.customer.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          orders: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              startDate: true,
              endDate: true,
              totalAmount: true,
              createdAt: true
            },
            orderBy: { createdAt: 'desc' },
            take: 10
          },
          contracts: {
            select: {
              id: true,
              contractNumber: true,
              status: true,
              startDate: true,
              endDate: true,
              createdAt: true
            },
            orderBy: { createdAt: 'desc' },
            take: 10
          }
        }
      });

      if (!customer) {
        throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
      }

      res.json({
        success: true,
        data: customer
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const customerData = req.body;

      // Check if customer with same document already exists
      const existingCustomer = await prisma.customer.findFirst({
        where: {
          document: customerData.document,
          tenantId: req.tenant!.id
        }
      });

      if (existingCustomer) {
        throw new AppError('Customer with this document already exists', 400, 'CUSTOMER_ALREADY_EXISTS');
      }

      const customer = await prisma.customer.create({
        data: {
          ...customerData,
          tenantId: req.tenant!.id
        }
      });

      logger.info(`Customer created: ${customer.name} (${customer.document}) by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        data: customer,
        message: 'Customer created successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const updateData = req.body;

      // Check if customer exists and belongs to tenant
      const existingCustomer = await prisma.customer.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingCustomer) {
        throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
      }

      // Check if document is being updated and already exists
      if (updateData.document && updateData.document !== existingCustomer.document) {
        const documentExists = await prisma.customer.findFirst({
          where: {
            document: updateData.document,
            tenantId: req.tenant!.id,
            id: { not: id }
          }
        });

        if (documentExists) {
          throw new AppError('Customer with this document already exists', 400, 'DOCUMENT_ALREADY_EXISTS');
        }
      }

      const customer = await prisma.customer.update({
        where: { id },
        data: updateData
      });

      logger.info(`Customer updated: ${customer.name} (${customer.document}) by ${req.user!.email}`);

      res.json({
        success: true,
        data: customer,
        message: 'Customer updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      // Check if customer exists and belongs to tenant
      const existingCustomer = await prisma.customer.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingCustomer) {
        throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
      }

      // Check if customer has active orders
      const activeOrders = await prisma.order.findFirst({
        where: {
          customerId: id,
          status: {
            in: ['CONFIRMED', 'IN_PROGRESS']
          }
        }
      });

      if (activeOrders) {
        throw new AppError('Cannot delete customer with active orders', 400, 'CUSTOMER_HAS_ACTIVE_ORDERS');
      }

      await prisma.customer.delete({
        where: { id }
      });

      logger.info(`Customer deleted: ${existingCustomer.name} (${existingCustomer.document}) by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Customer deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async getStats(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const customer = await prisma.customer.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!customer) {
        throw new AppError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
      }

      // Get customer statistics
      const [
        totalOrders,
        activeOrders,
        completedOrders,
        totalSpent,
        activeContracts
      ] = await Promise.all([
        prisma.order.count({
          where: { customerId: id }
        }),
        prisma.order.count({
          where: {
            customerId: id,
            status: { in: ['CONFIRMED', 'IN_PROGRESS'] }
          }
        }),
        prisma.order.count({
          where: {
            customerId: id,
            status: 'COMPLETED'
          }
        }),
        prisma.order.aggregate({
          where: {
            customerId: id,
            status: { not: 'CANCELLED' }
          },
          _sum: { totalAmount: true }
        }),
        prisma.contract.count({
          where: {
            customerId: id,
            status: 'ACTIVE'
          }
        })
      ]);

      // Get recent orders
      const recentOrders = await prisma.order.findMany({
        where: { customerId: id },
        select: {
          id: true,
          orderNumber: true,
          status: true,
          startDate: true,
          endDate: true,
          totalAmount: true,
          createdAt: true
        },
        orderBy: { createdAt: 'desc' },
        take: 5
      });

      const stats = {
        totalOrders,
        activeOrders,
        completedOrders,
        totalSpent: totalSpent._sum.totalAmount || 0,
        activeContracts,
        recentOrders
      };

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      next(error);
    }
  }
}
