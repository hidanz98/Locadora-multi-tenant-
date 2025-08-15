import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';

export class ProductController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        categoryId,
        isActive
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
          { description: { contains: String(search), mode: 'insensitive' } },
          { sku: { contains: String(search), mode: 'insensitive' } }
        ];
      }

      if (categoryId) {
        where.categoryId = String(categoryId);
      }

      if (isActive !== undefined) {
        where.isActive = Boolean(isActive);
      }

      // Get products with pagination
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
              select: { items: true }
            }
          },
          orderBy: { createdAt: 'desc' }
        }),
        prisma.product.count({ where })
      ]);

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: products,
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

      const product = await prisma.product.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          category: {
            select: { id: true, name: true }
          },
          variants: true,
          items: {
            select: {
              id: true,
              serialNumber: true,
              status: true,
              condition: true
            }
          }
        }
      });

      if (!product) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      res.json({
        success: true,
        data: product
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const productData = req.body;

      // Verify category belongs to tenant
      const category = await prisma.category.findFirst({
        where: {
          id: productData.categoryId,
          tenantId: req.tenant!.id
        }
      });

      if (!category) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }

      const product = await prisma.product.create({
        data: {
          ...productData,
          tenantId: req.tenant!.id
        },
        include: {
          category: {
            select: { id: true, name: true }
          }
        }
      });

      res.status(201).json({
        success: true,
        data: product,
        message: 'Product created successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const updateData = req.body;

      // Check if product exists and belongs to tenant
      const existingProduct = await prisma.product.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingProduct) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      // If categoryId is being updated, verify it belongs to tenant
      if (updateData.categoryId) {
        const category = await prisma.category.findFirst({
          where: {
            id: updateData.categoryId,
            tenantId: req.tenant!.id
          }
        });

        if (!category) {
          throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
        }
      }

      const product = await prisma.product.update({
        where: { id },
        data: updateData,
        include: {
          category: {
            select: { id: true, name: true }
          }
        }
      });

      res.json({
        success: true,
        data: product,
        message: 'Product updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      // Check if product exists and belongs to tenant
      const existingProduct = await prisma.product.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingProduct) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      // Check if product has active orders
      const activeOrders = await prisma.orderItem.findFirst({
        where: {
          productId: id,
          order: {
            status: {
              in: ['CONFIRMED', 'IN_PROGRESS']
            }
          }
        }
      });

      if (activeOrders) {
        throw new AppError('Cannot delete product with active orders', 400, 'PRODUCT_HAS_ACTIVE_ORDERS');
      }

      await prisma.product.delete({
        where: { id }
      });

      res.json({
        success: true,
        message: 'Product deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async checkAvailability(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { startDate, endDate } = req.query;

      // Check if product exists
      const product = await prisma.product.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id,
          isActive: true
        }
      });

      if (!product) {
        throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
      }

      // Get all items for this product
      const totalItems = await prisma.item.count({
        where: {
          productId: id,
          status: 'AVAILABLE'
        }
      });

      // Get items that are rented during the requested period
      const rentedItems = await prisma.orderItem.count({
        where: {
          productId: id,
          order: {
            status: {
              in: ['CONFIRMED', 'IN_PROGRESS']
            },
            OR: [
              {
                startDate: {
                  lte: new Date(endDate as string)
                },
                endDate: {
                  gte: new Date(startDate as string)
                }
              }
            ]
          }
        }
      });

      const availableItems = totalItems - rentedItems;

      res.json({
        success: true,
        data: {
          productId: id,
          totalItems,
          rentedItems,
          availableItems,
          isAvailable: availableItems > 0,
          period: {
            startDate,
            endDate
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }
}
