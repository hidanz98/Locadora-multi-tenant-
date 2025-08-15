import { Decimal } from '@prisma/client/runtime/library';

export interface RentalCalculation {
  dailyRate: number;
  customRate?: number;
  days: number;
  subtotal: number;
  discount?: number;
  total: number;
  depositAmount?: number;
}

export interface OrderItemCalculation {
  productId: string;
  quantity: number;
  dailyRate: number;
  customRate?: number;
  subtotal: number;
  total: number;
}

export class CalculationService {
  /**
   * Calculate rental cost for a single item
   */
  static calculateRentalCost(
    dailyRate: number,
    customRate: number | null,
    startDate: Date,
    endDate: Date,
    quantity: number = 1,
    discount: number = 0
  ): RentalCalculation {
    // Calculate number of days (minimum 1 day)
    const timeDiff = endDate.getTime() - startDate.getTime();
    const days = Math.max(1, Math.ceil(timeDiff / (1000 * 3600 * 24)));

    // Use custom rate if available, otherwise use daily rate
    const effectiveRate = customRate || dailyRate;
    
    // Calculate subtotal
    const subtotal = effectiveRate * days * quantity;
    
    // Apply discount
    const discountAmount = (subtotal * discount) / 100;
    const total = subtotal - discountAmount;

    return {
      dailyRate,
      customRate: customRate || undefined,
      days,
      subtotal,
      discount: discount > 0 ? discountAmount : undefined,
      total: Math.max(0, total) // Ensure total is never negative
    };
  }

  /**
   * Calculate total for multiple order items
   */
  static calculateOrderTotal(
    items: Array<{
      productId: string;
      quantity: number;
      dailyRate: number;
      customRate?: number;
    }>,
    startDate: Date,
    endDate: Date,
    globalDiscount: number = 0
  ): {
    items: OrderItemCalculation[];
    subtotal: number;
    discount: number;
    total: number;
    days: number;
  } {
    const timeDiff = endDate.getTime() - startDate.getTime();
    const days = Math.max(1, Math.ceil(timeDiff / (1000 * 3600 * 24)));

    const calculatedItems: OrderItemCalculation[] = items.map(item => {
      const effectiveRate = item.customRate || item.dailyRate;
      const subtotal = effectiveRate * days * item.quantity;
      
      return {
        productId: item.productId,
        quantity: item.quantity,
        dailyRate: item.dailyRate,
        customRate: item.customRate,
        subtotal,
        total: subtotal
      };
    });

    const subtotal = calculatedItems.reduce((sum, item) => sum + item.subtotal, 0);
    const discountAmount = (subtotal * globalDiscount) / 100;
    const total = Math.max(0, subtotal - discountAmount);

    return {
      items: calculatedItems,
      subtotal,
      discount: discountAmount,
      total,
      days
    };
  }

  /**
   * Calculate late fees for overdue returns
   */
  static calculateLateFees(
    originalEndDate: Date,
    actualReturnDate: Date,
    dailyRate: number,
    lateFeeMultiplier: number = 1.5
  ): {
    daysLate: number;
    lateFee: number;
  } {
    if (actualReturnDate <= originalEndDate) {
      return { daysLate: 0, lateFee: 0 };
    }

    const timeDiff = actualReturnDate.getTime() - originalEndDate.getTime();
    const daysLate = Math.ceil(timeDiff / (1000 * 3600 * 24));
    const lateFee = dailyRate * daysLate * lateFeeMultiplier;

    return {
      daysLate,
      lateFee: Math.max(0, lateFee)
    };
  }

  /**
   * Calculate deposit amount based on product value or percentage
   */
  static calculateDeposit(
    productValue: number,
    depositPercentage: number = 20,
    minimumDeposit: number = 50
  ): number {
    const calculatedDeposit = (productValue * depositPercentage) / 100;
    return Math.max(minimumDeposit, calculatedDeposit);
  }

  /**
   * Calculate discount based on rental duration
   */
  static calculateVolumeDiscount(days: number): number {
    if (days >= 30) return 15; // 15% discount for monthly rentals
    if (days >= 14) return 10; // 10% discount for bi-weekly rentals
    if (days >= 7) return 5;   // 5% discount for weekly rentals
    return 0;
  }

  /**
   * Calculate seasonal pricing adjustments
   */
  static calculateSeasonalAdjustment(
    baseRate: number,
    date: Date,
    seasonalRates?: { [month: number]: number }
  ): number {
    if (!seasonalRates) return baseRate;

    const month = date.getMonth() + 1; // JavaScript months are 0-indexed
    const adjustment = seasonalRates[month] || 1;
    
    return baseRate * adjustment;
  }

  /**
   * Convert Prisma Decimal to number for calculations
   */
  static decimalToNumber(decimal: Decimal): number {
    return parseFloat(decimal.toString());
  }

  /**
   * Convert number to Prisma Decimal
   */
  static numberToDecimal(num: number): Decimal {
    return new Decimal(num);
  }
}
