import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';

export class CategoryController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        parentId,
        isActive,
        includeHierarchy = false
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
          { description: { contains: String(search), mode: 'insensitive' } }
        ];
      }

      if (parentId === 'null' || parentId === '') {
        where.parentId = null;
      } else if (parentId) {
        where.parentId = String(parentId);
      }

      if (isActive !== undefined) {
        where.isActive = Boolean(isActive);
      }

      // Get categories with pagination
      const [categories, total] = await Promise.all([
        prisma.category.findMany({
          where,
          skip,
          take,
          include: {
            parent: includeHierarchy === 'true' ? {
              select: { id: true, name: true }
            } : false,
            children: includeHierarchy === 'true' ? {
              select: { id: true, name: true, isActive: true }
            } : false,
            _count: {
              select: { products: true, children: true }
            }
          },
          orderBy: { name: 'asc' }
        }),
        prisma.category.count({ where })
      ]);

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: categories,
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

      const category = await prisma.category.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          parent: {
            select: { id: true, name: true }
          },
          children: {
            select: { id: true, name: true, isActive: true }
          },
          products: {
            select: {
              id: true,
              name: true,
              sku: true,
              dailyRate: true,
              isActive: true
            },
            take: 10,
            orderBy: { name: 'asc' }
          },
          _count: {
            select: { products: true, children: true }
          }
        }
      });

      if (!category) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }

      res.json({
        success: true,
        data: category
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, description, parentId, isActive } = req.body;

      // Check if category with same name already exists in this tenant
      const existingCategory = await prisma.category.findFirst({
        where: {
          name,
          tenantId: req.tenant!.id,
          parentId: parentId || null
        }
      });

      if (existingCategory) {
        throw new AppError('Category with this name already exists in the same parent', 400, 'CATEGORY_ALREADY_EXISTS');
      }

      // Verify parent category exists and belongs to tenant if provided
      if (parentId) {
        const parentCategory = await prisma.category.findFirst({
          where: {
            id: parentId,
            tenantId: req.tenant!.id
          }
        });

        if (!parentCategory) {
          throw new AppError('Parent category not found', 404, 'PARENT_CATEGORY_NOT_FOUND');
        }
      }

      const category = await prisma.category.create({
        data: {
          name,
          description,
          parentId: parentId || null,
          isActive: isActive !== undefined ? isActive : true,
          tenantId: req.tenant!.id
        },
        include: {
          parent: {
            select: { id: true, name: true }
          }
        }
      });

      logger.info(`Category created: ${category.name} by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        data: category,
        message: 'Category created successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { name, description, parentId, isActive } = req.body;

      // Check if category exists and belongs to tenant
      const existingCategory = await prisma.category.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingCategory) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }

      // Prevent setting self as parent
      if (parentId === id) {
        throw new AppError('Category cannot be its own parent', 400, 'INVALID_PARENT');
      }

      // Check if name is being updated and already exists
      if (name && name !== existingCategory.name) {
        const nameExists = await prisma.category.findFirst({
          where: {
            name,
            tenantId: req.tenant!.id,
            parentId: parentId !== undefined ? (parentId || null) : existingCategory.parentId,
            id: { not: id }
          }
        });

        if (nameExists) {
          throw new AppError('Category with this name already exists in the same parent', 400, 'CATEGORY_NAME_EXISTS');
        }
      }

      // Verify parent category exists and belongs to tenant if provided
      if (parentId && parentId !== existingCategory.parentId) {
        const parentCategory = await prisma.category.findFirst({
          where: {
            id: parentId,
            tenantId: req.tenant!.id
          }
        });

        if (!parentCategory) {
          throw new AppError('Parent category not found', 404, 'PARENT_CATEGORY_NOT_FOUND');
        }

        // Prevent circular reference
        const isCircular = await this.checkCircularReference(id, parentId);
        if (isCircular) {
          throw new AppError('Cannot create circular reference in category hierarchy', 400, 'CIRCULAR_REFERENCE');
        }
      }

      const category = await prisma.category.update({
        where: { id },
        data: {
          name,
          description,
          parentId: parentId !== undefined ? (parentId || null) : undefined,
          isActive
        },
        include: {
          parent: {
            select: { id: true, name: true }
          }
        }
      });

      logger.info(`Category updated: ${category.name} by ${req.user!.email}`);

      res.json({
        success: true,
        data: category,
        message: 'Category updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      // Check if category exists and belongs to tenant
      const existingCategory = await prisma.category.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingCategory) {
        throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
      }

      // Check if category has products
      const productCount = await prisma.product.count({
        where: { categoryId: id }
      });

      if (productCount > 0) {
        throw new AppError('Cannot delete category with products', 400, 'CATEGORY_HAS_PRODUCTS');
      }

      // Check if category has children
      const childrenCount = await prisma.category.count({
        where: { parentId: id }
      });

      if (childrenCount > 0) {
        throw new AppError('Cannot delete category with subcategories', 400, 'CATEGORY_HAS_CHILDREN');
      }

      await prisma.category.delete({
        where: { id }
      });

      logger.info(`Category deleted: ${existingCategory.name} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Category deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async getHierarchy(req: Request, res: Response, next: NextFunction) {
    try {
      const { includeInactive = false } = req.query;

      const where: any = {
        tenantId: req.tenant!.id,
        parentId: null
      };

      if (includeInactive !== 'true') {
        where.isActive = true;
      }

      const categories = await this.buildCategoryTree(where);

      res.json({
        success: true,
        data: categories
      });
    } catch (error) {
      next(error);
    }
  }

  private async buildCategoryTree(where: any): Promise<any[]> {
    const rootCategories = await prisma.category.findMany({
      where,
      include: {
        _count: {
          select: { products: true }
        }
      },
      orderBy: { name: 'asc' }
    });

    const categoriesWithChildren = await Promise.all(
      rootCategories.map(async (category) => {
        const children = await this.buildCategoryTree({
          ...where,
          parentId: category.id
        });

        return {
          ...category,
          children: children.length > 0 ? children : undefined
        };
      })
    );

    return categoriesWithChildren;
  }

  private async checkCircularReference(categoryId: string, newParentId: string): Promise<boolean> {
    let currentParentId = newParentId;

    while (currentParentId) {
      if (currentParentId === categoryId) {
        return true;
      }

      const parent = await prisma.category.findUnique({
        where: { id: currentParentId },
        select: { parentId: true }
      });

      currentParentId = parent?.parentId || null;
    }

    return false;
  }
}
