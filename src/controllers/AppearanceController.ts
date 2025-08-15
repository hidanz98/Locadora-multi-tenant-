import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { AppError } from '../middlewares/errorHandler';
import { logger } from '../config/logger';

export class AppearanceController {
  async getAppearanceSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenant!.id;

      let appearanceSettings = await prisma.appearanceSettings.findUnique({
        where: { tenantId }
      });

      // If no settings exist, return default settings
      if (!appearanceSettings) {
        const defaultSettings = {
          colors: {
            primary: '#3B82F6',
            secondary: '#10B981',
            background: '#FFFFFF',
            text: '#1F2937'
          },
          logoUrl: null,
          faviconUrl: null,
          banners: [],
          layout: {
            gridColumns: 3,
            showPromotions: true,
            showTestimonials: true
          },
          customCss: null
        };

        res.json({
          success: true,
          data: defaultSettings
        });
        return;
      }

      res.json({
        success: true,
        data: {
          id: appearanceSettings.id,
          colors: appearanceSettings.colors,
          logoUrl: appearanceSettings.logoUrl,
          faviconUrl: appearanceSettings.faviconUrl,
          banners: appearanceSettings.banners,
          layout: appearanceSettings.layout,
          customCss: appearanceSettings.customCss,
          updatedAt: appearanceSettings.updatedAt
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async updateAppearanceSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenant!.id;
      const {
        colors,
        logoUrl,
        faviconUrl,
        banners,
        layout,
        customCss
      } = req.body;

      // Check if settings already exist
      const existingSettings = await prisma.appearanceSettings.findUnique({
        where: { tenantId }
      });

      let appearanceSettings;

      if (existingSettings) {
        // Update existing settings
        appearanceSettings = await prisma.appearanceSettings.update({
          where: { tenantId },
          data: {
            colors,
            logoUrl,
            faviconUrl,
            banners,
            layout,
            customCss
          }
        });
      } else {
        // Create new settings
        appearanceSettings = await prisma.appearanceSettings.create({
          data: {
            tenantId,
            colors,
            logoUrl,
            faviconUrl,
            banners,
            layout,
            customCss
          }
        });
      }

      logger.info(`Appearance settings updated for tenant: ${req.tenant!.name} by ${req.user!.email}`);

      res.json({
        success: true,
        data: {
          id: appearanceSettings.id,
          colors: appearanceSettings.colors,
          logoUrl: appearanceSettings.logoUrl,
          faviconUrl: appearanceSettings.faviconUrl,
          banners: appearanceSettings.banners,
          layout: appearanceSettings.layout,
          customCss: appearanceSettings.customCss,
          updatedAt: appearanceSettings.updatedAt
        },
        message: 'Appearance settings updated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async resetAppearanceSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const tenantId = req.tenant!.id;

      const defaultSettings = {
        colors: {
          primary: '#3B82F6',
          secondary: '#10B981',
          background: '#FFFFFF',
          text: '#1F2937'
        },
        logoUrl: null,
        faviconUrl: null,
        banners: [],
        layout: {
          gridColumns: 3,
          showPromotions: true,
          showTestimonials: true
        },
        customCss: null
      };

      // Check if settings exist
      const existingSettings = await prisma.appearanceSettings.findUnique({
        where: { tenantId }
      });

      let appearanceSettings;

      if (existingSettings) {
        appearanceSettings = await prisma.appearanceSettings.update({
          where: { tenantId },
          data: defaultSettings
        });
      } else {
        appearanceSettings = await prisma.appearanceSettings.create({
          data: {
            tenantId,
            ...defaultSettings
          }
        });
      }

      logger.info(`Appearance settings reset for tenant: ${req.tenant!.name} by ${req.user!.email}`);

      res.json({
        success: true,
        data: {
          id: appearanceSettings.id,
          colors: appearanceSettings.colors,
          logoUrl: appearanceSettings.logoUrl,
          faviconUrl: appearanceSettings.faviconUrl,
          banners: appearanceSettings.banners,
          layout: appearanceSettings.layout,
          customCss: appearanceSettings.customCss,
          updatedAt: appearanceSettings.updatedAt
        },
        message: 'Appearance settings reset to default'
      });
    } catch (error) {
      next(error);
    }
  }

  async previewAppearanceSettings(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        colors,
        logoUrl,
        faviconUrl,
        banners,
        layout,
        customCss
      } = req.body;

      // Validate the settings without saving
      const previewData = {
        colors: colors || {
          primary: '#3B82F6',
          secondary: '#10B981',
          background: '#FFFFFF',
          text: '#1F2937'
        },
        logoUrl,
        faviconUrl,
        banners: banners || [],
        layout: layout || {
          gridColumns: 3,
          showPromotions: true,
          showTestimonials: true
        },
        customCss,
        isPreview: true,
        previewedAt: new Date()
      };

      res.json({
        success: true,
        data: previewData,
        message: 'Preview generated successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async getAppearanceTemplates(req: Request, res: Response, next: NextFunction) {
    try {
      const templates = [
        {
          id: 'modern',
          name: 'Modern',
          description: 'Clean and modern design with blue accents',
          colors: {
            primary: '#3B82F6',
            secondary: '#10B981',
            background: '#FFFFFF',
            text: '#1F2937'
          },
          layout: {
            gridColumns: 3,
            showPromotions: true,
            showTestimonials: true
          }
        },
        {
          id: 'dark',
          name: 'Dark Theme',
          description: 'Dark theme with orange accents',
          colors: {
            primary: '#F59E0B',
            secondary: '#EF4444',
            background: '#1F2937',
            text: '#F9FAFB'
          },
          layout: {
            gridColumns: 4,
            showPromotions: true,
            showTestimonials: false
          }
        },
        {
          id: 'minimal',
          name: 'Minimal',
          description: 'Minimal design with green accents',
          colors: {
            primary: '#10B981',
            secondary: '#6B7280',
            background: '#F9FAFB',
            text: '#111827'
          },
          layout: {
            gridColumns: 2,
            showPromotions: false,
            showTestimonials: true
          }
        },
        {
          id: 'vibrant',
          name: 'Vibrant',
          description: 'Colorful and vibrant design',
          colors: {
            primary: '#8B5CF6',
            secondary: '#F59E0B',
            background: '#FFFFFF',
            text: '#1F2937'
          },
          layout: {
            gridColumns: 3,
            showPromotions: true,
            showTestimonials: true
          }
        },
        {
          id: 'professional',
          name: 'Professional',
          description: 'Professional and corporate design',
          colors: {
            primary: '#1F2937',
            secondary: '#6B7280',
            background: '#F3F4F6',
            text: '#111827'
          },
          layout: {
            gridColumns: 4,
            showPromotions: false,
            showTestimonials: false
          }
        }
      ];

      res.json({
        success: true,
        data: templates
      });
    } catch (error) {
      next(error);
    }
  }

  async applyTemplate(req: Request, res: Response, next: NextFunction) {
    try {
      const { templateId } = req.params;
      const tenantId = req.tenant!.id;

      // Get template data (this could be stored in database or config)
      const templates: any = {
        modern: {
          colors: {
            primary: '#3B82F6',
            secondary: '#10B981',
            background: '#FFFFFF',
            text: '#1F2937'
          },
          layout: {
            gridColumns: 3,
            showPromotions: true,
            showTestimonials: true
          }
        },
        dark: {
          colors: {
            primary: '#F59E0B',
            secondary: '#EF4444',
            background: '#1F2937',
            text: '#F9FAFB'
          },
          layout: {
            gridColumns: 4,
            showPromotions: true,
            showTestimonials: false
          }
        },
        minimal: {
          colors: {
            primary: '#10B981',
            secondary: '#6B7280',
            background: '#F9FAFB',
            text: '#111827'
          },
          layout: {
            gridColumns: 2,
            showPromotions: false,
            showTestimonials: true
          }
        },
        vibrant: {
          colors: {
            primary: '#8B5CF6',
            secondary: '#F59E0B',
            background: '#FFFFFF',
            text: '#1F2937'
          },
          layout: {
            gridColumns: 3,
            showPromotions: true,
            showTestimonials: true
          }
        },
        professional: {
          colors: {
            primary: '#1F2937',
            secondary: '#6B7280',
            background: '#F3F4F6',
            text: '#111827'
          },
          layout: {
            gridColumns: 4,
            showPromotions: false,
            showTestimonials: false
          }
        }
      };

      const template = templates[templateId];
      if (!template) {
        throw new AppError('Template not found', 404, 'TEMPLATE_NOT_FOUND');
      }

      // Apply template settings
      const existingSettings = await prisma.appearanceSettings.findUnique({
        where: { tenantId }
      });

      let appearanceSettings;
      const templateData = {
        ...template,
        logoUrl: existingSettings?.logoUrl || null,
        faviconUrl: existingSettings?.faviconUrl || null,
        banners: existingSettings?.banners || [],
        customCss: existingSettings?.customCss || null
      };

      if (existingSettings) {
        appearanceSettings = await prisma.appearanceSettings.update({
          where: { tenantId },
          data: templateData
        });
      } else {
        appearanceSettings = await prisma.appearanceSettings.create({
          data: {
            tenantId,
            ...templateData
          }
        });
      }

      logger.info(`Template '${templateId}' applied for tenant: ${req.tenant!.name} by ${req.user!.email}`);

      res.json({
        success: true,
        data: {
          id: appearanceSettings.id,
          colors: appearanceSettings.colors,
          logoUrl: appearanceSettings.logoUrl,
          faviconUrl: appearanceSettings.faviconUrl,
          banners: appearanceSettings.banners,
          layout: appearanceSettings.layout,
          customCss: appearanceSettings.customCss,
          updatedAt: appearanceSettings.updatedAt
        },
        message: `Template '${templateId}' applied successfully`
      });
    } catch (error) {
      next(error);
    }
  }
}
