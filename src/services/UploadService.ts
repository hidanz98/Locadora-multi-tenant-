import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../config/logger';
import { prisma } from '../config/database';

export interface UploadedFile {
  id: string;
  name: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  path: string;
  isPublic: boolean;
  uploadedAt: Date;
}

export interface AntivirusResult {
  isClean: boolean;
  threats?: string[];
  scanTime: number;
}

export class UploadService {
  private static readonly UPLOAD_DIR = process.env.UPLOAD_PATH || './uploads';
  private static readonly MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '10485760'); // 10MB
  private static readonly ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'text/csv'
  ];

  /**
   * Configure multer for file uploads
   */
  static getMulterConfig(subDir: string = 'documents'): multer.Multer {
    const storage = multer.diskStorage({
      destination: async (req, file, cb) => {
        const uploadPath = path.join(this.UPLOAD_DIR, subDir);
        
        try {
          await fs.access(uploadPath);
        } catch {
          await fs.mkdir(uploadPath, { recursive: true });
        }
        
        cb(null, uploadPath);
      },
      filename: (req, file, cb) => {
        const uniqueSuffix = `${Date.now()}-${uuidv4()}`;
        const extension = path.extname(file.originalname);
        cb(null, `${uniqueSuffix}${extension}`);
      }
    });

    const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
      if (this.ALLOWED_MIME_TYPES.includes(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error(`File type ${file.mimetype} is not allowed`));
      }
    };

    return multer({
      storage,
      fileFilter,
      limits: {
        fileSize: this.MAX_FILE_SIZE,
        files: 10 // Maximum 10 files per upload
      }
    });
  }

  /**
   * Save file information to database
   */
  static async saveFileToDatabase(
    tenantId: string,
    file: Express.Multer.File,
    name: string,
    contractId?: string,
    isPublic: boolean = false
  ): Promise<UploadedFile> {
    const document = await prisma.document.create({
      data: {
        name,
        filename: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        path: file.path,
        isPublic,
        tenantId,
        contractId: contractId || undefined
      }
    });

    return {
      id: document.id,
      name: document.name,
      filename: document.filename,
      originalName: document.originalName,
      mimeType: document.mimeType,
      size: document.size,
      path: document.path,
      isPublic: document.isPublic,
      uploadedAt: document.uploadedAt
    };
  }

  /**
   * Delete file from filesystem and database
   */
  static async deleteFile(fileId: string, tenantId: string): Promise<void> {
    const document = await prisma.document.findUnique({
      where: { id: fileId, tenantId }
    });

    if (!document) {
      throw new Error('File not found');
    }

    try {
      // Delete from filesystem
      await fs.unlink(document.path);
      logger.info(`File deleted from filesystem: ${document.path}`);
    } catch (error) {
      logger.warn(`Failed to delete file from filesystem: ${error}`);
      // Continue with database deletion even if file system deletion fails
    }

    // Delete from database
    await prisma.document.delete({
      where: { id: fileId, tenantId }
    });

    logger.info(`File deleted from database: ${fileId}`);
  }

  /**
   * Get file information
   */
  static async getFile(fileId: string, tenantId: string): Promise<UploadedFile | null> {
    const document = await prisma.document.findUnique({
      where: { id: fileId, tenantId }
    });

    if (!document) {
      return null;
    }

    return {
      id: document.id,
      name: document.name,
      filename: document.filename,
      originalName: document.originalName,
      mimeType: document.mimeType,
      size: document.size,
      path: document.path,
      isPublic: document.isPublic,
      uploadedAt: document.uploadedAt
    };
  }

  /**
   * List files with pagination
   */
  static async listFiles(
    tenantId: string,
    page: number = 1,
    limit: number = 10,
    contractId?: string
  ): Promise<{
    files: UploadedFile[];
    total: number;
    pages: number;
  }> {
    const offset = (page - 1) * limit;

    const where = {
      tenantId,
      ...(contractId && { contractId })
    };

    const [documents, total] = await Promise.all([
      prisma.document.findMany({
        where,
        orderBy: { uploadedAt: 'desc' },
        skip: offset,
        take: limit
      }),
      prisma.document.count({ where })
    ]);

    const files = documents.map(doc => ({
      id: doc.id,
      name: doc.name,
      filename: doc.filename,
      originalName: doc.originalName,
      mimeType: doc.mimeType,
      size: doc.size,
      path: doc.path,
      isPublic: doc.isPublic,
      uploadedAt: doc.uploadedAt
    }));

    return {
      files,
      total,
      pages: Math.ceil(total / limit)
    };
  }

  /**
   * Antivirus scan (stub implementation)
   */
  static async scanFile(filePath: string): Promise<AntivirusResult> {
    const startTime = Date.now();
    
    // This is a stub implementation
    // In a real application, you would integrate with ClamAV or another antivirus solution
    
    if (process.env.ANTIVIRUS_ENABLED === 'true') {
      try {
        // Simulate antivirus scan
        await new Promise(resolve => setTimeout(resolve, 100));
        
        // Check file extension for obviously malicious files
        const suspiciousExtensions = ['.exe', '.bat', '.cmd', '.com', '.scr', '.vbs', '.js'];
        const extension = path.extname(filePath).toLowerCase();
        
        if (suspiciousExtensions.includes(extension)) {
          return {
            isClean: false,
            threats: [`Suspicious file extension: ${extension}`],
            scanTime: Date.now() - startTime
          };
        }

        // Check file size (files over 100MB might be suspicious)
        const stats = await fs.stat(filePath);
        if (stats.size > 100 * 1024 * 1024) {
          logger.warn(`Large file uploaded: ${filePath} (${stats.size} bytes)`);
        }

        return {
          isClean: true,
          scanTime: Date.now() - startTime
        };
      } catch (error) {
        logger.error('Antivirus scan failed:', error);
        
        // Fail safe - reject file if scan fails
        return {
          isClean: false,
          threats: ['Antivirus scan failed'],
          scanTime: Date.now() - startTime
        };
      }
    }

    // If antivirus is disabled, always return clean
    return {
      isClean: true,
      scanTime: Date.now() - startTime
    };
  }

  /**
   * Process uploaded file with antivirus scan
   */
  static async processUpload(
    tenantId: string,
    file: Express.Multer.File,
    name: string,
    contractId?: string,
    isPublic: boolean = false
  ): Promise<UploadedFile> {
    try {
      // Scan file for viruses
      const scanResult = await this.scanFile(file.path);
      
      if (!scanResult.isClean) {
        // Delete the infected file
        try {
          await fs.unlink(file.path);
        } catch (error) {
          logger.error('Failed to delete infected file:', error);
        }
        
        throw new Error(`File rejected: ${scanResult.threats?.join(', ') || 'Security scan failed'}`);
      }

      logger.info(`File scanned successfully in ${scanResult.scanTime}ms: ${file.filename}`);

      // Save to database
      return await this.saveFileToDatabase(tenantId, file, name, contractId, isPublic);
    } catch (error) {
      // Clean up file if processing fails
      try {
        await fs.unlink(file.path);
      } catch (cleanupError) {
        logger.error('Failed to cleanup file after processing error:', cleanupError);
      }
      
      throw error;
    }
  }

  /**
   * Get file stream for download
   */
  static async getFileStream(fileId: string, tenantId: string): Promise<{
    stream: NodeJS.ReadableStream;
    filename: string;
    mimeType: string;
    size: number;
  }> {
    const file = await this.getFile(fileId, tenantId);
    
    if (!file) {
      throw new Error('File not found');
    }

    // Check if file exists on filesystem
    try {
      await fs.access(file.path);
    } catch (error) {
      throw new Error('File not found on filesystem');
    }

    const fs_stream = require('fs');
    const stream = fs_stream.createReadStream(file.path);

    return {
      stream,
      filename: file.originalName,
      mimeType: file.mimeType,
      size: file.size
    };
  }

  /**
   * Clean up old temporary files
   */
  static async cleanupOldFiles(daysOld: number = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);

    const oldDocuments = await prisma.document.findMany({
      where: {
        uploadedAt: { lt: cutoffDate },
        contractId: null // Only cleanup files not associated with contracts
      }
    });

    let deletedCount = 0;

    for (const doc of oldDocuments) {
      try {
        await fs.unlink(doc.path);
        await prisma.document.delete({ where: { id: doc.id } });
        deletedCount++;
        logger.info(`Cleaned up old file: ${doc.filename}`);
      } catch (error) {
        logger.error(`Failed to cleanup file ${doc.filename}:`, error);
      }
    }

    logger.info(`Cleaned up ${deletedCount} old files`);
    return deletedCount;
  }
}
