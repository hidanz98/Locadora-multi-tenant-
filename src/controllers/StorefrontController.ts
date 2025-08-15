import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { CalculationService } from '../services/CalculationService';
import { AvailabilityService } from '../services/AvailabilityService';
import { ContractService } from '../services/ContractService';
import { CouponService } from '../services/CouponService';

export class StorefrontController {
  async getProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        category,
        query,
        availableFrom,
        availableTo,
        page = 1,
        size = 12,
        sort = 'created'
      } = req.query;

      const skip = (Number(page) - 1) * Number(size);
      const take = Number(size);

      // Build where clause
      const where: any = {
        tenantId: req.tenant!.id,
        isActive: true
      };

      // Category filter
      if (category) {
        const categoryRecord = await prisma.category.findFirst({
          where: {
            name: { contains: String(category), mode: 'insensitive' },
            tenantId: req.tenant!.id,
            isActive: true
          }
        });

        if (categoryRecord) {
          where.categoryId = categoryRecord.id;
        }
      }

      // Search query
      if (query) {
        where.OR = [
          { name: { contains: String(query), mode: 'insensitive' } },
          { description: { contains: String(query), mode: 'insensitive' } }
        ];
      }

      // Sort options
      let orderBy: any = { createdAt: 'desc' };
      switch (sort) {
        case 'name':
          orderBy = { name: 'asc' };
          break;
        case 'price':
          orderBy = { dailyRate: 'asc' };
          break;
        case 'popular':
          // For now, use creation date - could be enhanced with actual popularity metrics
          orderBy = { createdAt: 'desc' };
          break;
        default:
          orderBy = { createdAt: 'desc' };
      }

      // Get products
      const [products, total] = await Promise.all([
        prisma.product.findMany({
          where,
          skip,
          take,
          include: {
            category: {
              select: { id: true, name: true }
            },
            _count: {
              select: { 
                items: {
                  where: { status: 'AVAILABLE' }
                }
              }
            }
          },
          orderBy
        }),
        prisma.product.count({ where })
      ]);

      // Check availability for each product if date range provided
      let productsWithAvailability = products;
      if (availableFrom && availableTo) {
        const startDate = new Date(String(availableFrom));
        const endDate = new Date(String(availableTo));

        productsWithAvailability = await Promise.all(
          products.map(async (product) => {
            const availability = await AvailabilityService.checkAvailability(
              req.tenant!.id,
              product.id,
              startDate,
              endDate,
              1
            );

            return {
              ...product,
              isAvailable: availability.isAvailable,
              availableQuantity: availability.availableQuantity
            };
          })
        );

        // Filter out unavailable products if date range is specified
        productsWithAvailability = productsWithAvailability.filter(p => p.isAvailable);
      }

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: productsWithAvailability.map(product => ({
          id: product.id,
          name: product.name,
          description: product.description,
          sku: product.sku,
          dailyRate: product.dailyRate,
          customRate: product.customRate,
          minRentalDays: product.minRentalDays,
          maxRentalDays: product.maxRentalDays,
          requiresDeposit: product.requiresDeposit,
          depositAmount: product.depositAmount,
          images: product.images,
          category: product.category,
          availableItems: product._count.items,
          isAvailable: (product as any).isAvailable ?? true,
          availableQuantity: (product as any).availableQuantity ?? product._count.items
        })),
        pagination: {
          page: Number(page),
          size: take,
          total: productsWithAvailability.length,
          totalPages: Math.ceil(productsWithAvailability.length / take),
          hasNext: Number(page) < totalPages,
          hasPrev: Number(page) > 1
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getProductById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const product = await prisma.product.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id,
          isActive: true
        },
        include: {
          category: {
            select: { id: true, name: true }
          },
          items: {
            where: { status: 'AVAILABLE' },
            select: {
              id: true,
              serialNumber: true,
              condition: true
            }
          },
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              sku: true,
              dailyRate: true,
              attributes: true
            }
          }
        }
      });

      if (!product) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      res.json({
        success: true,
        data: {
          id: product.id,
          name: product.name,
          description: product.description,
          sku: product.sku,
          dailyRate: product.dailyRate,
          customRate: product.customRate,
          minRentalDays: product.minRentalDays,
          maxRentalDays: product.maxRentalDays,
          requiresDeposit: product.requiresDeposit,
          depositAmount: product.depositAmount,
          specifications: product.specifications,
          images: product.images,
          category: product.category,
          availableItems: product.items,
          variants: product.variants
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async calculateCartPrice(req: Request, res: Response, next: NextFunction) {
    try {
      const { items, couponCode } = req.body;

      // Get products for all items
      const productIds = items.map((item: any) => item.productId);
      const products = await prisma.product.findMany({
        where: {
          id: { in: productIds },
          tenantId: req.tenant!.id,
          isActive: true
        }
      });

      if (products.length !== productIds.length) {
        throw new AppError('Some products not found or inactive', 404, 'PRODUCTS_NOT_FOUND');
      }

      let totalSubtotal = 0;
      let totalDeposit = 0;
      const calculatedItems = [];

      // Calculate each item
      for (const item of items) {
        const product = products.find(p => p.id === item.productId)!;
        const startDate = new Date(item.startDate);
        const endDate = new Date(item.endDate);

        // Check availability considering maintenance blocks
        const availability = await AvailabilityService.checkAvailability(
          req.tenant!.id,
          product.id,
          startDate,
          endDate,
          item.quantity
        );

        if (!availability.isAvailable) {
          throw new AppError(
            `Product ${product.name} not available for the selected period: ${availability.unavailableReasons.join(', ')}`,
            400,
            'PRODUCT_NOT_AVAILABLE'
          );
        }

        // Calculate rental cost
        const calculation = CalculationService.calculateRentalCost(
          CalculationService.decimalToNumber(product.dailyRate),
          product.customRate ? CalculationService.decimalToNumber(product.customRate) : null,
          startDate,
          endDate,
          item.quantity
        );

        totalSubtotal += calculation.subtotal;

        // Calculate deposit if required
        let itemDeposit = 0;
        if (product.requiresDeposit && product.depositAmount) {
          itemDeposit = CalculationService.decimalToNumber(product.depositAmount) * item.quantity;
          totalDeposit += itemDeposit;
        }

        calculatedItems.push({
          productId: product.id,
          productName: product.name,
          quantity: item.quantity,
          days: calculation.days,
          dailyRate: calculation.dailyRate,
          customRate: calculation.customRate,
          subtotal: calculation.subtotal,
          deposit: itemDeposit,
          period: {
            startDate: item.startDate,
            endDate: item.endDate
          }
        });
      }

      // Apply coupon if provided
      let discount = 0;
      let couponDetails = null;
      if (couponCode) {
        try {
          const couponResult = await CouponService.applyCoupon(
            req.tenant!.id,
            couponCode,
            totalSubtotal
          );
          discount = couponResult.discountAmount;
          couponDetails = {
            code: couponResult.code,
            name: couponResult.name,
            type: couponResult.type,
            value: couponResult.value,
            discountAmount: couponResult.discountAmount
          };
        } catch (error) {
          // Coupon error - continue without discount but include error message
          logger.warn(`Coupon application failed: ${error}`);
        }
      }

      const total = Math.max(0, totalSubtotal - discount);

      res.json({
        success: true,
        data: {
          items: calculatedItems,
          subtotal: totalSubtotal,
          discount,
          total,
          totalDeposit,
          coupon: couponDetails,
          summary: {
            totalItems: items.length,
            totalQuantity: items.reduce((sum: number, item: any) => sum + item.quantity, 0),
            averageDailyRate: totalSubtotal / calculatedItems.reduce((sum, item) => sum + (item.days * item.quantity), 0)
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async checkout(req: Request, res: Response, next: NextFunction) {
    try {
      const { customer: customerData, items, couponCode, notes } = req.body;

      // Check if customer exists or create new one
      let customer = await prisma.customer.findFirst({
        where: {
          document: customerData.document,
          tenantId: req.tenant!.id
        }
      });

      if (!customer) {
        customer = await prisma.customer.create({
          data: {
            ...customerData,
            tenantId: req.tenant!.id
          }
        });
      } else {
        // Update existing customer info
        customer = await prisma.customer.update({
          where: { id: customer.id },
          data: {
            name: customerData.name,
            email: customerData.email,
            phone: customerData.phone,
            address: customerData.address
          }
        });
      }

      // Get products for all items
      const productIds = items.map((item: any) => item.productId);
      const products = await prisma.product.findMany({
        where: {
          id: { in: productIds },
          tenantId: req.tenant!.id,
          isActive: true
        }
      });

      if (products.length !== productIds.length) {
        throw new AppError('Some products not found or inactive', 404, 'PRODUCTS_NOT_FOUND');
      }

      // Validate availability for all items
      for (const item of items) {
        const product = products.find(p => p.id === item.productId)!;
        const startDate = new Date(item.startDate);
        const endDate = new Date(item.endDate);

        const availability = await AvailabilityService.checkAvailability(
          req.tenant!.id,
          product.id,
          startDate,
          endDate,
          item.quantity
        );

        if (!availability.isAvailable) {
          throw new AppError(
            `Product ${product.name} not available for the selected period`,
            400,
            'PRODUCT_NOT_AVAILABLE'
          );
        }

        // If specific serial number requested, validate it
        if (item.serialNumber) {
          const specificItem = await prisma.item.findFirst({
            where: {
              serialNumber: item.serialNumber,
              productId: product.id,
              status: 'AVAILABLE'
            }
          });

          if (!specificItem) {
            throw new AppError(
              `Item with serial number ${item.serialNumber} not available`,
              400,
              'ITEM_NOT_AVAILABLE'
            );
          }
        }
      }

      // Calculate order total
      const calculationItems = items.map((item: any) => {
        const product = products.find(p => p.id === item.productId)!;
        return {
          productId: item.productId,
          quantity: item.quantity,
          dailyRate: CalculationService.decimalToNumber(product.dailyRate),
          customRate: product.customRate ? CalculationService.decimalToNumber(product.customRate) : undefined
        };
      });

      // Use the first item's dates for order calculation (assuming same period for all items)
      const orderStartDate = new Date(items[0].startDate);
      const orderEndDate = new Date(items[0].endDate);

      const calculation = CalculationService.calculateOrderTotal(
        calculationItems,
        orderStartDate,
        orderEndDate,
        0 // No discount at order level for now
      );

      // Apply coupon if provided
      let finalTotal = calculation.total;
      let couponDiscount = 0;
      if (couponCode) {
        try {
          const couponResult = await CouponService.applyCoupon(
            req.tenant!.id,
            couponCode,
            calculation.total
          );
          couponDiscount = couponResult.discountAmount;
          finalTotal = Math.max(0, calculation.total - couponDiscount);
        } catch (error) {
          logger.warn(`Coupon application failed during checkout: ${error}`);
          // Continue without coupon
        }
      }

      // Generate order number
      const orderCount = await prisma.order.count({
        where: { tenantId: req.tenant!.id }
      });
      const orderNumber = `WEB${String(orderCount + 1).padStart(6, '0')}`;

      // Create order in transaction
      const result = await prisma.$transaction(async (tx) => {
        // Create order
        const order = await tx.order.create({
          data: {
            orderNumber,
            customerId: customer!.id,
            userId: customer!.id, // For storefront orders, use customer as user reference
            tenantId: req.tenant!.id,
            startDate: orderStartDate,
            endDate: orderEndDate,
            totalAmount: finalTotal,
            discount: couponDiscount > 0 ? couponDiscount : null,
            notes: notes || 'Created via storefront',
            status: 'DRAFT'
          }
        });

        // Create order items and block availability
        const orderItems = [];
        for (const item of items) {
          const product = products.find(p => p.id === item.productId)!;
          const calculatedItem = calculation.items.find(ci => ci.productId === item.productId)!;

          let blockedItemIds: string[] = [];
          
          // Block specific item by serial number or available items
          if (item.serialNumber) {
            const specificItem = await tx.item.findFirst({
              where: {
                serialNumber: item.serialNumber,
                productId: product.id,
                status: 'AVAILABLE'
              }
            });

            if (specificItem) {
              await tx.item.update({
                where: { id: specificItem.id },
                data: { status: 'RENTED' }
              });
              blockedItemIds = [specificItem.id];
            }
          } else {
            blockedItemIds = await AvailabilityService.blockAvailability(
              req.tenant!.id,
              product.id,
              orderStartDate,
              orderEndDate,
              item.quantity,
              order.id
            );
          }

          const orderItem = await tx.orderItem.create({
            data: {
              orderId: order.id,
              productId: product.id,
              itemId: blockedItemIds[0] || null, // Link to first blocked item
              quantity: item.quantity,
              dailyRate: product.dailyRate,
              customRate: null,
              totalAmount: calculatedItem.total,
              notes: item.serialNumber ? `Serial: ${item.serialNumber}` : null
            }
          });

          orderItems.push(orderItem);
        }

        return { order, orderItems };
      });

      // Generate contract stub (basic contract without full details)
      let contractId = null;
      try {
        const contractResult = await ContractService.createContract(
          req.tenant!.id,
          result.order.id,
          ContractService.getDefaultTerms(),
          customer.id // Use customer as user for storefront contracts
        );
        contractId = contractResult.contractId;
      } catch (error) {
        logger.error('Failed to create contract during checkout:', error);
        // Continue without contract - can be generated later
      }

      // Update coupon usage if applied successfully
      if (couponCode && couponDiscount > 0) {
        try {
          await CouponService.incrementUsage(req.tenant!.id, couponCode);
        } catch (error) {
          logger.error('Failed to increment coupon usage:', error);
        }
      }

      logger.info(`Storefront checkout completed: ${result.order.orderNumber} for ${customer.name}`);

      res.status(201).json({
        success: true,
        data: {
          orderId: result.order.id,
          orderNumber: result.order.orderNumber,
          contractId,
          customer: {
            id: customer.id,
            name: customer.name,
            email: customer.email
          },
          items: result.orderItems.length,
          total: finalTotal,
          discount: couponDiscount,
          status: result.order.status
        },
        message: 'Order created successfully'
      });
    } catch (error) {
      next(error);
    }
  }
}
