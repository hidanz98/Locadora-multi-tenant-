import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';
import { UploadService } from '../services/UploadService';

export class DocumentController {
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        page = 1,
        limit = 10,
        contractId,
        search,
        sortBy = 'uploadedAt',
        sortOrder = 'desc'
      } = req.query;

      const result = await UploadService.listFiles(
        req.tenant!.id,
        Number(page),
        Number(limit),
        contractId as string
      );

      res.json({
        success: true,
        data: result.files,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total: result.total,
          totalPages: result.pages,
          hasNext: Number(page) < result.pages,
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

      const document = await UploadService.getFile(id, req.tenant!.id);

      if (!document) {
        throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
      }

      res.json({
        success: true,
        data: document
      });
    } catch (error) {
      next(error);
    }
  }

  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      const upload = UploadService.getMulterConfig('documents');
      
      upload.array('files', 10)(req, res, async (err) => {
        if (err) {
          return next(new AppError(err.message, 400, 'UPLOAD_ERROR'));
        }

        const files = req.files as Express.Multer.File[];
        const { name, contractId, isPublic } = req.body;

        if (!files || files.length === 0) {
          throw new AppError('No files uploaded', 400, 'NO_FILES_UPLOADED');
        }

        // Verify contract belongs to tenant if provided
        if (contractId) {
          const contract = await prisma.contract.findFirst({
            where: {
              id: contractId,
              tenantId: req.tenant!.id
            }
          });

          if (!contract) {
            throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
          }
        }

        try {
          const uploadedFiles = await Promise.all(
            files.map(async (file, index) => {
              const fileName = name || `Document ${index + 1}`;
              return await UploadService.processUpload(
                req.tenant!.id,
                file,
                fileName,
                contractId,
                Boolean(isPublic)
              );
            })
          );

          logger.info(`${uploadedFiles.length} files uploaded by ${req.user!.email}`);

          res.status(201).json({
            success: true,
            data: uploadedFiles,
            message: `${uploadedFiles.length} file(s) uploaded successfully`
          });
        } catch (uploadError) {
          next(uploadError);
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async download(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const fileInfo = await UploadService.getFileStream(id, req.tenant!.id);

      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Length', fileInfo.size);
      res.setHeader('Content-Disposition', `attachment; filename="${fileInfo.filename}"`);

      fileInfo.stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  async view(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const document = await UploadService.getFile(id, req.tenant!.id);

      if (!document) {
        throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
      }

      // Only allow viewing of public documents or if user has access
      if (!document.isPublic) {
        // Add additional access control logic here if needed
        // For now, all authenticated users can view documents in their tenant
      }

      const fileInfo = await UploadService.getFileStream(id, req.tenant!.id);

      res.setHeader('Content-Type', fileInfo.mimeType);
      res.setHeader('Content-Length', fileInfo.size);
      res.setHeader('Content-Disposition', `inline; filename="${fileInfo.filename}"`);

      fileInfo.stream.pipe(res);
    } catch (error) {
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { name, isPublic } = req.body;

      const document = await prisma.document.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!document) {
        throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
      }

      const updatedDocument = await prisma.document.update({
        where: { id },
        data: {
          name,
          isPublic: isPublic !== undefined ? Boolean(isPublic) : undefined
        }
      });

      res.json({
        success: true,
        data: {
          id: updatedDocument.id,
          name: updatedDocument.name,
          filename: updatedDocument.filename,
          originalName: updatedDocument.originalName,
          mimeType: updatedDocument.mimeType,
          size: updatedDocument.size,
          path: updatedDocument.path,
          isPublic: updatedDocument.isPublic,
          uploadedAt: updatedDocument.uploadedAt
        },
        message: 'Document updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const document = await prisma.document.findFirst({
        where: {
          id,
          tenantId: req.tenant!.id
        }
      });

      if (!document) {
        throw new AppError('Document not found', 404, 'DOCUMENT_NOT_FOUND');
      }

      await UploadService.deleteFile(id, req.tenant!.id);

      logger.info(`Document deleted: ${document.name} by ${req.user!.email}`);

      res.json({
        success: true,
        message: 'Document deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async getContractDocuments(req: Request, res: Response, next: NextFunction) {
    try {
      const { contractId } = req.params;
      const { page = 1, limit = 10 } = req.query;

      // Verify contract belongs to tenant
      const contract = await prisma.contract.findFirst({
        where: {
          id: contractId,
          tenantId: req.tenant!.id
        }
      });

      if (!contract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      const result = await UploadService.listFiles(
        req.tenant!.id,
        Number(page),
        Number(limit),
        contractId
      );

      res.json({
        success: true,
        data: result.files,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total: result.total,
          totalPages: result.pages,
          hasNext: Number(page) < result.pages,
          hasPrev: Number(page) > 1
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async uploadContractDocument(req: Request, res: Response, next: NextFunction) {
    try {
      const { contractId } = req.params;
      
      // Verify contract belongs to tenant
      const contract = await prisma.contract.findFirst({
        where: {
          id: contractId,
          tenantId: req.tenant!.id
        }
      });

      if (!contract) {
        throw new AppError('Contract not found', 404, 'CONTRACT_NOT_FOUND');
      }

      // Set contractId in request body for upload processing
      req.body.contractId = contractId;
      
      // Call the regular upload method
      return this.upload(req, res, next);
    } catch (error) {
      next(error);
    }
  }
}
