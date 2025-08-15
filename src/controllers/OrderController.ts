import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { CalculationService } from '../services/CalculationService';
import { AvailabilityService } from '../services/AvailabilityService';
import { OrderStatus } from '@prisma/client';

export class OrderController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        status,
        customerId,
        startDate,
        endDate,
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
          { orderNumber: { contains: String(search), mode: 'insensitive' } },
          { customer: { name: { contains: String(search), mode: 'insensitive' } } },
          { customer: { document: { contains: String(search), mode: 'insensitive' } } }
        ];
      }

      if (status) {
        where.status = status as OrderStatus;
      }

      if (customerId) {
        where.customerId = String(customerId);
      }

      if (startDate) {
        where.startDate = { gte: new Date(String(startDate)) };
      }

      if (endDate) {
        where.endDate = { lte: new Date(String(endDate)) };
      }

      // Get orders with pagination
      const [orders, total] = await Promise.all([
        prisma.order.findMany({
          where,
          skip,
          take,
          include: {
            customer: {
              select: { id: true, name: true, document: true, phone: true }
            },
            user: {
              select: { id: true, name: true, email: true }
            },
            orderItems: {
              include: {
                product: {
                  select: { id: true, name: true, sku: true }
                },
                item: {
                  select: { id: true, serialNumber: true }
                }
              }
            },
            _count: {
              select: { orderItems: true }
            }
          },
          orderBy: { [String(sortBy)]: sortOrder }
        }),
        prisma.order.count({ where })
      ]);

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: orders,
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

      const order = await prisma.order.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          customer: true,
          user: {
            select: { id: true, name: true, email: true }
          },
          orderItems: {
            include: {
              product: {
                include: {
                  category: { select: { id: true, name: true } }
                }
              },
              item: true
            }
          },
          contract: {
            select: {
              id: true,
              contractNumber: true,
              status: true,
              pdfPath: true
            }
          },
          invoices: {
            select: {
              id: true,
              invoiceNumber: true,
              amount: true,
              issueDate: true,
              dueDate: true
            }
          }
        }
      });

      if (!order) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }

      res.json({
        success: true,
        data: order
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const { customerId, startDate, endDate, items, discount, notes } = req.body;

      // Verify customer exists and belongs to tenant
      const customer = await prisma.customer.findFirst({
        where: {
          id: customerId,
          tenantId: req.tenant!.id,
          isActive: true
        }
      });

      if (!customer) {
        throw new AppError('Customer not found or inactive', 404, 'CUSTOMER_NOT_FOUND');
      }

      const orderStartDate = new Date(startDate);
      const orderEndDate = new Date(endDate);

      // Check availability for all items
      const availabilityChecks = await Promise.all(
        items.map((item: any) =>
          AvailabilityService.checkAvailability(
            req.tenant!.id,
            item.productId,
            orderStartDate,
            orderEndDate,
            item.quantity
          )
        )
      );

      const unavailableItems = availabilityChecks.filter(check => !check.isAvailable);
      if (unavailableItems.length > 0) {
        throw new AppError(
          `Items not available: ${unavailableItems.map(item => item.unavailableReasons.join(', ')).join('; ')}`,
          400,
          'ITEMS_NOT_AVAILABLE'
        );
      }

      // Get product details for calculation
      const products = await prisma.product.findMany({
        where: {
          id: { in: items.map((item: any) => item.productId) },
          tenantId: req.tenant!.id,
          isActive: true
        }
      });

      if (products.length !== items.length) {
        throw new AppError('Some products not found or inactive', 404, 'PRODUCTS_NOT_FOUND');
      }

      // Calculate order total
      const calculationItems = items.map((item: any) => {
        const product = products.find(p => p.id === item.productId)!;
        return {
          productId: item.productId,
          quantity: item.quantity,
          dailyRate: CalculationService.decimalToNumber(product.dailyRate),
          customRate: item.customRate || (product.customRate ? CalculationService.decimalToNumber(product.customRate) : undefined)
        };
      });

      const calculation = CalculationService.calculateOrderTotal(
        calculationItems,
        orderStartDate,
        orderEndDate,
        discount || 0
      );

      // Generate order number
      const orderCount = await prisma.order.count({
        where: { tenantId: req.tenant!.id }
      });
      const orderNumber = `ORD${String(orderCount + 1).padStart(6, '0')}`;

      // Create order with items in transaction
      const order = await prisma.$transaction(async (tx) => {
        const newOrder = await tx.order.create({
          data: {
            orderNumber,
            customerId,
            userId: req.user!.id,
            tenantId: req.tenant!.id,
            startDate: orderStartDate,
            endDate: orderEndDate,
            totalAmount: calculation.total,
            discount: calculation.discount > 0 ? calculation.discount : null,
            notes,
            status: OrderStatus.DRAFT
          }
        });

        // Create order items
        const orderItems = await Promise.all(
          items.map(async (item: any, index: number) => {
            const product = products.find(p => p.id === item.productId)!;
            const calculatedItem = calculation.items[index];
            
            return tx.orderItem.create({
              data: {
                orderId: newOrder.id,
                productId: item.productId,
                itemId: item.itemId || null,
                quantity: item.quantity,
                dailyRate: product.dailyRate,
                customRate: item.customRate ? CalculationService.numberToDecimal(item.customRate) : null,
                totalAmount: calculatedItem.total,
                notes: item.notes
              }
            });
          })
        );

        return { ...newOrder, orderItems };
      });

      logger.info(`Order created: ${orderNumber} by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        data: order,
        message: 'Order created successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status, startDate, endDate, discount, notes } = req.body;

      // Check if order exists and belongs to tenant
      const existingOrder = await prisma.order.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          orderItems: {
            include: { product: true }
          }
        }
      });

      if (!existingOrder) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }

      // Prevent updates to completed or cancelled orders
      if (['COMPLETED', 'CANCELLED'].includes(existingOrder.status)) {
        throw new AppError('Cannot update completed or cancelled orders', 400, 'ORDER_NOT_EDITABLE');
      }

      let updateData: any = { notes };

      // Handle status change
      if (status && status !== existingOrder.status) {
        if (status === OrderStatus.CONFIRMED && existingOrder.status === OrderStatus.DRAFT) {
          // Block availability when confirming order
          for (const orderItem of existingOrder.orderItems) {
            await AvailabilityService.blockAvailability(
              req.tenant!.id,
              orderItem.productId,
              existingOrder.startDate,
              existingOrder.endDate,
              orderItem.quantity,
              existingOrder.id
            );
          }
        } else if (status === OrderStatus.CANCELLED) {
          // Release blocked availability when cancelling
          const itemIds = existingOrder.orderItems
            .filter(item => item.itemId)
            .map(item => item.itemId!);
          
          if (itemIds.length > 0) {
            await AvailabilityService.releaseAvailability(req.tenant!.id, itemIds);
          }
        }

        updateData.status = status;
      }

      // Handle date changes
      if (startDate || endDate) {
        const newStartDate = startDate ? new Date(startDate) : existingOrder.startDate;
        const newEndDate = endDate ? new Date(endDate) : existingOrder.endDate;

        // Recalculate total if dates changed
        if (newStartDate.getTime() !== existingOrder.startDate.getTime() || 
            newEndDate.getTime() !== existingOrder.endDate.getTime()) {
          
          const calculationItems = existingOrder.orderItems.map(item => ({
            productId: item.productId,
            quantity: item.quantity,
            dailyRate: CalculationService.decimalToNumber(item.dailyRate),
            customRate: item.customRate ? CalculationService.decimalToNumber(item.customRate) : undefined
          }));

          const calculation = CalculationService.calculateOrderTotal(
            calculationItems,
            newStartDate,
            newEndDate,
            discount !== undefined ? discount : (existingOrder.discount ? CalculationService.decimalToNumber(existingOrder.discount) : 0)
          );

          updateData.startDate = newStartDate;
          updateData.endDate = newEndDate;
          updateData.totalAmount = calculation.total;
          updateData.discount = calculation.discount > 0 ? calculation.discount : null;
        }
      } else if (discount !== undefined) {
        // Recalculate total if only discount changed
        const calculationItems = existingOrder.orderItems.map(item => ({
          productId: item.productId,
          quantity: item.quantity,
          dailyRate: CalculationService.decimalToNumber(item.dailyRate),
          customRate: item.customRate ? CalculationService.decimalToNumber(item.customRate) : undefined
        }));

        const calculation = CalculationService.calculateOrderTotal(
          calculationItems,
          existingOrder.startDate,
          existingOrder.endDate,
          discount
        );

        updateData.totalAmount = calculation.total;
        updateData.discount = calculation.discount > 0 ? calculation.discount : null;
      }

      const order = await prisma.order.update({
        where: { id },
        data: updateData,
        include: {
          customer: {
            select: { id: true, name: true, document: true }
          },
          orderItems: {
            include: {
              product: {
                select: { id: true, name: true, sku: true }
              }
            }
          }
        }
      });

      logger.info(`Order updated: ${order.orderNumber} by ${req.user!.email}`);

      res.json({
        success: true,
        data: order,
        message: 'Order updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      // Check if order exists and belongs to tenant
      const existingOrder = await prisma.order.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          orderItems: true,
          contract: true
        }
      });

      if (!existingOrder) {
        throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
      }

      // Only allow deletion of draft orders
      if (existingOrder.status !== OrderStatus.DRAFT) {
        throw new AppError('Only draft orders can be deleted', 400, 'ORDER_NOT_DELETABLE');
      }

      // Check if order has contracts
      if (existingOrder.contract) {
        throw new AppError('Cannot delete order with associated contract', 400, 'ORDER_HAS_CONTRACT');
      }

      await prisma.order.delete({
        where: { id }
      });

      logger.info(`Order deleted: ${existingOrder.orderNumber} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Order deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async calculateCost(req: Request, res: Response, next: NextFunction) {
    try {
      const { items, startDate, endDate, discount } = req.body;

      const orderStartDate = new Date(startDate);
      const orderEndDate = new Date(endDate);

      // Get product details
      const products = await prisma.product.findMany({
        where: {
          id: { in: items.map((item: any) => item.productId) },
          tenantId: req.tenant!.id,
          isActive: true
        }
      });

      if (products.length !== items.length) {
        throw new AppError('Some products not found or inactive', 404, 'PRODUCTS_NOT_FOUND');
      }

      // Calculate order total
      const calculationItems = items.map((item: any) => {
        const product = products.find(p => p.id === item.productId)!;
        return {
          productId: item.productId,
          quantity: item.quantity,
          dailyRate: CalculationService.decimalToNumber(product.dailyRate),
          customRate: item.customRate || (product.customRate ? CalculationService.decimalToNumber(product.customRate) : undefined)
        };
      });

      const calculation = CalculationService.calculateOrderTotal(
        calculationItems,
        orderStartDate,
        orderEndDate,
        discount || 0
      );

      res.json({
        success: true,
        data: {
          items: calculation.items,
          subtotal: calculation.subtotal,
          discount: calculation.discount,
          total: calculation.total,
          days: calculation.days,
          period: {
            startDate: orderStartDate,
            endDate: orderEndDate
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }
}
