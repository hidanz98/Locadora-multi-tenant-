import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';

export interface CouponApplicationResult {
  code: string;
  name: string;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT';
  value: number;
  discountAmount: number;
  originalAmount: number;
  finalAmount: number;
}

export class CouponService {
  /**
   * Apply coupon to an order amount
   */
  static async applyCoupon(
    tenantId: string,
    couponCode: string,
    orderAmount: number
  ): Promise<CouponApplicationResult> {
    const coupon = await prisma.coupon.findFirst({
      where: {
        code: couponCode.toUpperCase(),
        tenantId,
        isActive: true,
        validFrom: { lte: new Date() },
        validTo: { gte: new Date() }
      }
    });

    if (!coupon) {
      throw new AppError('Invalid or expired coupon', 400, 'INVALID_COUPON');
    }

    // Check usage limit
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
      throw new AppError('Coupon usage limit exceeded', 400, 'COUPON_LIMIT_EXCEEDED');
    }

    // Check minimum amount
    if (coupon.minAmount && orderAmount < parseFloat(coupon.minAmount.toString())) {
      throw new AppError(
        `Minimum order amount of ${coupon.minAmount} required for this coupon`,
        400,
        'MINIMUM_AMOUNT_NOT_REACHED'
      );
    }

    const couponValue = parseFloat(coupon.value.toString());
    let discountAmount = 0;

    // Calculate discount
    if (coupon.type === 'PERCENTAGE') {
      discountAmount = (orderAmount * couponValue) / 100;
    } else if (coupon.type === 'FIXED_AMOUNT') {
      discountAmount = couponValue;
    }

    // Apply maximum discount limit
    if (coupon.maxDiscount) {
      const maxDiscount = parseFloat(coupon.maxDiscount.toString());
      discountAmount = Math.min(discountAmount, maxDiscount);
    }

    // Ensure discount doesn't exceed order amount
    discountAmount = Math.min(discountAmount, orderAmount);

    const finalAmount = Math.max(0, orderAmount - discountAmount);

    logger.info(`Coupon ${couponCode} applied: ${discountAmount} discount on ${orderAmount}`);

    return {
      code: coupon.code,
      name: coupon.name,
      type: coupon.type as 'PERCENTAGE' | 'FIXED_AMOUNT',
      value: couponValue,
      discountAmount,
      originalAmount: orderAmount,
      finalAmount
    };
  }

  /**
   * Validate coupon without applying it
   */
  static async validateCoupon(
    tenantId: string,
    couponCode: string,
    orderAmount?: number
  ): Promise<{
    isValid: boolean;
    coupon?: any;
    reason?: string;
  }> {
    try {
      const coupon = await prisma.coupon.findFirst({
        where: {
          code: couponCode.toUpperCase(),
          tenantId,
          isActive: true
        }
      });

      if (!coupon) {
        return { isValid: false, reason: 'Coupon not found' };
      }

      const now = new Date();
      if (coupon.validFrom > now) {
        return { isValid: false, reason: 'Coupon not yet valid' };
      }

      if (coupon.validTo < now) {
        return { isValid: false, reason: 'Coupon has expired' };
      }

      if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
        return { isValid: false, reason: 'Coupon usage limit exceeded' };
      }

      if (orderAmount && coupon.minAmount && orderAmount < parseFloat(coupon.minAmount.toString())) {
        return { 
          isValid: false, 
          reason: `Minimum order amount of ${coupon.minAmount} required` 
        };
      }

      return { isValid: true, coupon };
    } catch (error) {
      logger.error('Error validating coupon:', error);
      return { isValid: false, reason: 'Error validating coupon' };
    }
  }

  /**
   * Increment coupon usage count
   */
  static async incrementUsage(tenantId: string, couponCode: string): Promise<void> {
    await prisma.coupon.updateMany({
      where: {
        code: couponCode.toUpperCase(),
        tenantId
      },
      data: {
        usageCount: { increment: 1 }
      }
    });

    logger.info(`Incremented usage count for coupon: ${couponCode}`);
  }

  /**
   * Create a new coupon
   */
  static async createCoupon(tenantId: string, couponData: {
    code: string;
    name: string;
    description?: string;
    type: 'PERCENTAGE' | 'FIXED_AMOUNT';
    value: number;
    minAmount?: number;
    maxDiscount?: number;
    usageLimit?: number;
    validFrom: Date;
    validTo: Date;
    isActive?: boolean;
  }): Promise<any> {
    // Check if coupon code already exists
    const existingCoupon = await prisma.coupon.findFirst({
      where: {
        code: couponData.code.toUpperCase(),
        tenantId
      }
    });

    if (existingCoupon) {
      throw new AppError('Coupon code already exists', 400, 'COUPON_CODE_EXISTS');
    }

    const coupon = await prisma.coupon.create({
      data: {
        ...couponData,
        code: couponData.code.toUpperCase(),
        tenantId
      }
    });

    logger.info(`Coupon created: ${coupon.code} for tenant ${tenantId}`);
    return coupon;
  }

  /**
   * Update coupon
   */
  static async updateCoupon(
    tenantId: string,
    couponId: string,
    updateData: Partial<{
      name: string;
      description: string;
      type: 'PERCENTAGE' | 'FIXED_AMOUNT';
      value: number;
      minAmount: number;
      maxDiscount: number;
      usageLimit: number;
      validFrom: Date;
      validTo: Date;
      isActive: boolean;
    }>
  ): Promise<any> {
    const coupon = await prisma.coupon.findFirst({
      where: { id: couponId, tenantId }
    });

    if (!coupon) {
      throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');
    }

    const updatedCoupon = await prisma.coupon.update({
      where: { id: couponId },
      data: updateData
    });

    logger.info(`Coupon updated: ${updatedCoupon.code}`);
    return updatedCoupon;
  }

  /**
   * Delete coupon
   */
  static async deleteCoupon(tenantId: string, couponId: string): Promise<void> {
    const coupon = await prisma.coupon.findFirst({
      where: { id: couponId, tenantId }
    });

    if (!coupon) {
      throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');
    }

    await prisma.coupon.delete({
      where: { id: couponId }
    });

    logger.info(`Coupon deleted: ${coupon.code}`);
  }

  /**
   * Get coupon statistics
   */
  static async getCouponStats(tenantId: string, couponId: string): Promise<{
    coupon: any;
    usageRate: number;
    remainingUses: number | null;
    totalDiscount: number;
  }> {
    const coupon = await prisma.coupon.findFirst({
      where: { id: couponId, tenantId }
    });

    if (!coupon) {
      throw new AppError('Coupon not found', 404, 'COUPON_NOT_FOUND');
    }

    const usageRate = coupon.usageLimit 
      ? (coupon.usageCount / coupon.usageLimit) * 100 
      : 0;

    const remainingUses = coupon.usageLimit 
      ? Math.max(0, coupon.usageLimit - coupon.usageCount)
      : null;

    // Calculate total discount given (this would require tracking actual usage)
    // For now, estimate based on average order value and usage count
    const estimatedTotalDiscount = coupon.usageCount * parseFloat(coupon.value.toString());

    return {
      coupon,
      usageRate,
      remainingUses,
      totalDiscount: estimatedTotalDiscount
    };
  }

  /**
   * Get active coupons for a tenant
   */
  static async getActiveCoupons(tenantId: string): Promise<any[]> {
    const now = new Date();
    
    return await prisma.coupon.findMany({
      where: {
        tenantId,
        isActive: true,
        validFrom: { lte: now },
        validTo: { gte: now },
        OR: [
          { usageLimit: null },
          { usageCount: { lt: prisma.coupon.fields.usageLimit } }
        ]
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Generate automatic coupon code
   */
  static generateCouponCode(prefix: string = 'SAVE'): string {
    const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `${prefix}${randomSuffix}`;
  }

  /**
   * Create welcome coupon for new customers
   */
  static async createWelcomeCoupon(tenantId: string): Promise<any> {
    const code = this.generateCouponCode('WELCOME');
    const validFrom = new Date();
    const validTo = new Date();
    validTo.setMonth(validTo.getMonth() + 1); // Valid for 1 month

    return await this.createCoupon(tenantId, {
      code,
      name: 'Welcome Discount',
      description: 'Welcome discount for new customers',
      type: 'PERCENTAGE',
      value: 10, // 10% discount
      minAmount: 50, // Minimum order of 50
      maxDiscount: 20, // Maximum discount of 20
      usageLimit: 1, // Single use
      validFrom,
      validTo,
      isActive: true
    });
  }
}
