import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { ContractService } from '../services/ContractService';
import { ContractStatus } from '@prisma/client';

export class ContractController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        search,
        status,
        customerId,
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
          { contractNumber: { contains: String(search), mode: 'insensitive' } },
          { customer: { name: { contains: String(search), mode: 'insensitive' } } },
          { customer: { document: { contains: String(search), mode: 'insensitive' } } }
        ];
      }

      if (status) {
        where.status = status as ContractStatus;
      }

      if (customerId) {
        where.customerId = String(customerId);
      }

      // Get contracts with pagination
      const [contracts, total] = await Promise.all([
        prisma.contract.findMany({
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
            order: {
              select: { id: true, orderNumber: true, totalAmount: true }
            }
          },
          orderBy: { [String(sortBy)]: sortOrder }
        }),
        prisma.contract.count({ where })
      ]);

      const totalPages = Math.ceil(total / take);

      res.json({
        success: true,
        data: contracts,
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

      const contract = await prisma.contract.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        },
        include: {
          customer: true,
          user: {
            select: { id: true, name: true, email: true }
          },
          order: {
            include: {
              orderItems: {
                include: {
                  product: {
                    select: { id: true, name: true, sku: true }
                  },
                  item: {
                    select: { id: true, serialNumber: true }
                  }
                }
              }
            }
          },
          documents: {
            select: {
              id: true,
              name: true,
              filename: true,
              originalName: true,
              mimeType: true,
              size: true,
              uploadedAt: true
            }
          }
        }
      });

      if (!contract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      res.json({
        success: true,
        data: contract
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const { orderId, terms, startDate, endDate } = req.body;

      // Verify order exists and belongs to tenant
      const order = await prisma.order.findFirst({
        where: {
          id: orderId,
          tenantId: req.tenant!.id,
          status: { in: ['CONFIRMED', 'IN_PROGRESS'] }
        },
        include: {
          contract: true
        }
      });

      if (!order) {
        throw new AppError('Order not found or not confirmed', 404, 'ORDER_NOT_FOUND');
      }

      // Check if contract already exists for this order
      if (order.contract) {
        throw new AppError('Contract already exists for this order', 400, 'CONTRACT_ALREADY_EXISTS');
      }

      // Use provided terms or default terms
      const contractTerms = terms || ContractService.getDefaultTerms();

      // Create contract with PDF generation
      const result = await ContractService.createContract(
        req.tenant!.id,
        orderId,
        contractTerms,
        req.user!.id
      );

      const contract = await prisma.contract.findUnique({
        where: { id: result.contractId },
        include: {
          customer: {
            select: { id: true, name: true, document: true }
          },
          order: {
            select: { id: true, orderNumber: true, totalAmount: true }
          }
        }
      });

      logger.info(`Contract created: ${contract!.contractNumber} by ${req.user!.email}`);

      res.status(201).json({
        success: true,
        data: contract,
        message: 'Contract created successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { status, terms, startDate, endDate } = req.body;

      // Check if contract exists and belongs to tenant
      const existingContract = await prisma.contract.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingContract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      // Prevent updates to completed or cancelled contracts
      if (['COMPLETED', 'CANCELLED'].includes(existingContract.status)) {
        throw new AppError('Cannot update completed or cancelled contracts', 400, 'CONTRACT_NOT_EDITABLE');
      }

      const updateData: any = {};

      if (status) updateData.status = status;
      if (terms) updateData.terms = terms;
      if (startDate) updateData.startDate = new Date(startDate);
      if (endDate) updateData.endDate = new Date(endDate);

      // If terms changed and contract is still draft, regenerate PDF
      if (terms && existingContract.status === ContractStatus.DRAFT) {
        try {
          const contractData = await ContractService.getContractData(id, req.tenant!.id);
          if (contractData) {
            const updatedContractData = { ...contractData, terms };
            const pdfBuffer = await ContractService.generateContractPDF(updatedContractData);
            const pdfPath = await ContractService.saveContractPDF(existingContract.contractNumber, pdfBuffer);
            
            updateData.pdfPath = pdfPath;
            updateData.htmlContent = await ContractService.generateContractHTML(updatedContractData);
          }
        } catch (error) {
          logger.error('Failed to regenerate contract PDF:', error);
          // Continue with update even if PDF generation fails
        }
      }

      const contract = await prisma.contract.update({
        where: { id },
        data: updateData,
        include: {
          customer: {
            select: { id: true, name: true, document: true }
          },
          order: {
            select: { id: true, orderNumber: true, totalAmount: true }
          }
        }
      });

      logger.info(`Contract updated: ${contract.contractNumber} by ${req.user!.email}`);

      res.json({
        success: true,
        data: contract,
        message: 'Contract updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      // Check if contract exists and belongs to tenant
      const existingContract = await prisma.contract.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!existingContract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      // Only allow deletion of draft contracts
      if (existingContract.status !== ContractStatus.DRAFT) {
        throw new AppError('Only draft contracts can be deleted', 400, 'CONTRACT_NOT_DELETABLE');
      }

      await prisma.contract.delete({
        where: { id }
      });

      logger.info(`Contract deleted: ${existingContract.contractNumber} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Contract deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async downloadPDF(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const contract = await prisma.contract.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!contract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      if (!contract.pdfPath) {
        throw new AppError('Contract PDF not available', 404, 'PDF_NOT_FOUND');
      }

      // Check if file exists
      const fs = require('fs');
      if (!fs.existsSync(contract.pdfPath)) {
        throw new AppError('Contract PDF file not found', 404, 'PDF_FILE_NOT_FOUND');
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="contract-${contract.contractNumber}.pdf"`);
      
      const fileStream = fs.createReadStream(contract.pdfPath);
      fileStream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  async signContract(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const contract = await prisma.contract.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!contract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      if (contract.status !== ContractStatus.DRAFT) {
        throw new AppError('Contract is not in draft status', 400, 'CONTRACT_NOT_SIGNABLE');
      }

      const updatedContract = await prisma.contract.update({
        where: { id },
        data: {
          status: ContractStatus.ACTIVE,
          signedAt: new Date()
        },
        include: {
          customer: {
            select: { id: true, name: true, document: true }
          },
          order: {
            select: { id: true, orderNumber: true }
          }
        }
      });

      logger.info(`Contract signed: ${updatedContract.contractNumber} by ${req.user!.email}`);

      res.json({
        success: true,
        data: updatedContract,
        message: 'Contract signed successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async getTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const defaultTerms = ContractService.getDefaultTerms();

      res.json({
        success: true,
        data: {
          terms: defaultTerms
        }
      });
    } catch (error) {
      next(error);
    }
  }
}
