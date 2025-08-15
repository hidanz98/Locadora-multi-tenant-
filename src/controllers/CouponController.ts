import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { CouponService } from '../services/CouponService';

export class CouponController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        isActive,
        type
      } = req.query;

      const skip = (Number(page) - 1) * Number(limit);
      const take = Number(limit);

      const where: any = {
        tenantId: req.tenant!.id
      };

      if (search) {
        where.OR = [
          { code: { contains: String(search), mode: 'insensitive' } },
          { name: { contains: String(search), mode: 'insensitive' } }
        ];
      }

      if (isActive !== undefined) {
        where.isActive = String(isActive) === 'true';
      }

      if (type) {
        where.type = String(type);
      }

      const orderBy: any = {};
      orderBy[String(sortBy)] = String(sortOrder);

      const [coupons, total] = await Promise.all([
        prisma.coupon.findMany({
          where,
          skip,
          take,
          orderBy
        }),
        prisma.coupon.count({ where })
      ]);

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: coupons,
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

      const coupon = await prisma.coupon.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!coupon) {
        throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');
      }

      res.json({
        success: true,
        data: coupon
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const couponData = req.body;

      const coupon = await CouponService.createCoupon(req.tenant!.id, {
        ...couponData,
        validFrom: new Date(couponData.validFrom),
        validTo: new Date(couponData.validTo)
      });

      logger.info(`Coupon created: ${coupon.code} by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        data: coupon,
        message: 'Coupon created successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const updateData = req.body;

      // Convert date strings to Date objects if present
      if (updateData.validFrom) {
        updateData.validFrom = new Date(updateData.validFrom);
      }
      if (updateData.validTo) {
        updateData.validTo = new Date(updateData.validTo);
      }

      const coupon = await CouponService.updateCoupon(req.tenant!.id, id, updateData);

      logger.info(`Coupon updated: ${coupon.code} by ${req.user!.email}`);

      res.json({
        success: true,
        data: coupon,
        message: 'Coupon updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      await CouponService.deleteCoupon(req.tenant!.id, id);

      logger.info(`Coupon deleted: ${id} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Coupon deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async validate(req: Request, res: Response, next: NextFunction) {
    try {
      const { code } = req.params;
      const { amount } = req.query;

      const validation = await CouponService.validateCoupon(
        req.tenant!.id,
        code,
        amount ? Number(amount) : undefined
      );

      res.json({
        success: true,
        data: {
          isValid: validation.isValid,
          reason: validation.reason,
          coupon: validation.coupon ? {
            code: validation.coupon.code,
            name: validation.coupon.name,
            type: validation.coupon.type,
            value: validation.coupon.value,
            minAmount: validation.coupon.minAmount,
            maxDiscount: validation.coupon.maxDiscount
          } : null
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async getStats(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const stats = await CouponService.getCouponStats(req.tenant!.id, id);

      res.json({
        success: true,
        data: stats
      });
    } catch (error) {
      next(error);
    }
  }

  async getActive(req: Request, res: Response, next: NextFunction) {
    try {
      const coupons = await CouponService.getActiveCoupons(req.tenant!.id);

      res.json({
        success: true,
        data: coupons
      });
    } catch (error) {
      next(error);
    }
  }

  async generateCode(req: Request, res: Response, next: NextFunction) {
    try {
      const { prefix = 'SAVE' } = req.body;

      const code = CouponService.generateCouponCode(prefix);

      res.json({
        success: true,
        data: { code }
      });
    } catch (error) {
      next(error);
    }
  }
}
