import { prisma } from '../config/database';
import { ItemStatus, OrderStatus } from '@prisma/client';

export interface AvailabilityCheck {
  productId: string;
  isAvailable: boolean;
  availableQuantity: number;
  totalQuantity: number;
  unavailableReasons: string[];
}

export interface AvailabilityPeriod {
  startDate: Date;
  endDate: Date;
  productId: string;
  quantity: number;
}

export class AvailabilityService {
  /**
   * Check product availability for a specific period
   */
  static async checkAvailability(
    tenantId: string,
    productId: string,
    startDate: Date,
    endDate: Date,
    requiredQuantity: number = 1
  ): Promise<AvailabilityCheck> {
    // Get total items for this product
    const totalItems = await prisma.item.count({
      where: {
        productId,
        product: { tenantId }
      }
    });

    // Get items that are available (not rented, in maintenance, or unavailable)
    const availableItems = await prisma.item.count({
      where: {
        productId,
        status: ItemStatus.AVAILABLE,
        product: { tenantId }
      }
    });

    // Get items that are rented during the requested period
    const rentedItems = await prisma.orderItem.count({
      where: {
        productId,
        order: {
          tenantId,
          status: {
            in: [OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS]
          },
          OR: [
            {
              startDate: { lte: endDate },
              endDate: { gte: startDate }
            }
          ]
        }
      }
    });

    // Get items in maintenance during the period
    const maintenanceItems = await prisma.item.count({
      where: {
        productId,
        product: { tenantId },
        OR: [
          // Items currently in maintenance status
          { status: ItemStatus.MAINTENANCE },
          // Items with scheduled maintenance during the requested period
          {
            maintenances: {
              some: {
                OR: [
                  // Maintenance scheduled during the period
                  {
                    scheduledAt: {
                      gte: startDate,
                      lte: endDate
                    },
                    status: {
                      in: ['SCHEDULED', 'IN_PROGRESS']
                    }
                  },
                  // Ongoing maintenance that overlaps with the period
                  {
                    startedAt: { lte: endDate },
                    OR: [
                      { completedAt: null }, // Not completed yet
                      { completedAt: { gte: startDate } } // Completed after period start
                    ],
                    status: 'IN_PROGRESS'
                  }
                ]
              }
            }
          }
        ]
      }
    });

    const unavailableQuantity = rentedItems + maintenanceItems;
    const actualAvailableQuantity = Math.max(0, totalItems - unavailableQuantity);
    
    const unavailableReasons: string[] = [];
    if (rentedItems > 0) {
      unavailableReasons.push(`${rentedItems} items already rented for this period`);
    }
    if (maintenanceItems > 0) {
      unavailableReasons.push(`${maintenanceItems} items scheduled for maintenance`);
    }
    if (actualAvailableQuantity === 0 && totalItems === 0) {
      unavailableReasons.push('No items exist for this product');
    }

    return {
      productId,
      isAvailable: actualAvailableQuantity >= requiredQuantity,
      availableQuantity: actualAvailableQuantity,
      totalQuantity: totalItems,
      unavailableReasons
    };
  }

  /**
   * Check availability for multiple products
   */
  static async checkMultipleAvailability(
    tenantId: string,
    periods: AvailabilityPeriod[]
  ): Promise<AvailabilityCheck[]> {
    const results: AvailabilityCheck[] = [];

    for (const period of periods) {
      const availability = await this.checkAvailability(
        tenantId,
        period.productId,
        period.startDate,
        period.endDate,
        period.quantity
      );
      results.push(availability);
    }

    return results;
  }

  /**
   * Block availability for a specific period (when creating an order)
   */
  static async blockAvailability(
    tenantId: string,
    productId: string,
    startDate: Date,
    endDate: Date,
    quantity: number,
    orderId: string
  ): Promise<string[]> {
    // Find available items for this product
    const availableItems = await prisma.item.findMany({
      where: {
        productId,
        status: ItemStatus.AVAILABLE,
        product: { tenantId }
      },
      take: quantity,
      orderBy: { createdAt: 'asc' }
    });

    if (availableItems.length < quantity) {
      throw new Error(`Only ${availableItems.length} items available, but ${quantity} requested`);
    }

    // Update item status to rented
    const itemIds = availableItems.map(item => item.id);
    await prisma.item.updateMany({
      where: {
        id: { in: itemIds }
      },
      data: {
        status: ItemStatus.RENTED
      }
    });

    return itemIds;
  }

  /**
   * Release blocked availability (when canceling or completing an order)
   */
  static async releaseAvailability(
    tenantId: string,
    itemIds: string[]
  ): Promise<void> {
    await prisma.item.updateMany({
      where: {
        id: { in: itemIds },
        product: { tenantId }
      },
      data: {
        status: ItemStatus.AVAILABLE
      }
    });
  }

  /**
   * Get availability calendar for a product
   */
  static async getAvailabilityCalendar(
    tenantId: string,
    productId: string,
    startDate: Date,
    endDate: Date
  ): Promise<Array<{
    date: Date;
    availableQuantity: number;
    totalQuantity: number;
    bookings: Array<{
      orderId: string;
      customerName: string;
      quantity: number;
    }>;
  }>> {
    const calendar: Array<{
      date: Date;
      availableQuantity: number;
      totalQuantity: number;
      bookings: Array<{
        orderId: string;
        customerName: string;
        quantity: number;
      }>;
    }> = [];

    const totalItems = await prisma.item.count({
      where: {
        productId,
        product: { tenantId }
      }
    });

    // Get all orders that overlap with the date range
    const orders = await prisma.order.findMany({
      where: {
        tenantId,
        status: {
          in: [OrderStatus.CONFIRMED, OrderStatus.IN_PROGRESS]
        },
        orderItems: {
          some: { productId }
        },
        OR: [
          {
            startDate: { lte: endDate },
            endDate: { gte: startDate }
          }
        ]
      },
      include: {
        customer: { select: { name: true } },
        orderItems: {
          where: { productId },
          select: { quantity: true }
        }
      }
    });

    // Generate calendar for each day
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dayBookings = orders
        .filter(order => 
          currentDate >= order.startDate && currentDate <= order.endDate
        )
        .map(order => ({
          orderId: order.id,
          customerName: order.customer.name,
          quantity: order.orderItems.reduce((sum, item) => sum + item.quantity, 0)
        }));

      const bookedQuantity = dayBookings.reduce((sum, booking) => sum + booking.quantity, 0);
      const availableQuantity = Math.max(0, totalItems - bookedQuantity);

      calendar.push({
        date: new Date(currentDate),
        availableQuantity,
        totalQuantity: totalItems,
        bookings: dayBookings
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }

    return calendar;
  }

  /**
   * Find next available date for a product
   */
  static async findNextAvailableDate(
    tenantId: string,
    productId: string,
    requiredQuantity: number,
    fromDate: Date = new Date()
  ): Promise<Date | null> {
    const maxDaysToCheck = 90; // Check up to 3 months ahead
    const currentDate = new Date(fromDate);
    currentDate.setHours(0, 0, 0, 0);

    for (let i = 0; i < maxDaysToCheck; i++) {
      const checkDate = new Date(currentDate);
      checkDate.setDate(currentDate.getDate() + i);
      
      const nextDay = new Date(checkDate);
      nextDay.setDate(checkDate.getDate() + 1);

      const availability = await this.checkAvailability(
        tenantId,
        productId,
        checkDate,
        nextDay,
        requiredQuantity
      );

      if (availability.isAvailable) {
        return checkDate;
      }
    }

    return null; // No availability found in the next 90 days
  }
}
