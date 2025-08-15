import { z } from 'zod';

// Enums para compatibilidade (agora usando enums do Prisma)
export const UserRole = z.enum(['MASTER', 'LOCADORA_ADMIN', 'LOCADORA_STAFF', 'CLIENTE']);
export const UserStatus = z.enum(['ACTIVE', 'INVITED', 'SUSPENDED']);
export const TenantPlan = z.enum(['BASIC', 'PREMIUM', 'SUPER_PREMIUM', 'MASTER_CONTROL']);
export const TenantStatus = z.enum(['ACTIVE', 'SUSPENDED']);

// Types para compatibilidade
export type UserRole = z.infer<typeof UserRole>;
export type UserStatus = z.infer<typeof UserStatus>;
export type TenantPlan = z.infer<typeof TenantPlan>;
export type TenantStatus = z.infer<typeof TenantStatus>;

// Common schemas
export const idSchema = z.object({
  id: z.string().uuid('Invalid ID format')
});

export const paginationSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(10),
  search: z.string().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
});

// Auth schemas
export const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  twoFactorCode: z.string().length(6, 'Two-factor code must be 6 digits').optional()
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required')
});

export const setup2FASchema = z.object({
  code: z.string().length(6, 'Two-factor code must be 6 digits')
});

export const disable2FASchema = z.object({
  code: z.string().length(6, 'Two-factor code must be 6 digits')
});

export const inviteUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  role: UserRole.default('CLIENTE'),
  tenantId: z.string().uuid('Invalid tenant ID').optional()
});

export const acceptInviteSchema = z.object({
  token: z.string().min(1, 'Invitation token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters').optional()
});

export const forgotPasswordSchema = z.object({
  email: z.string().email('Invalid email format')
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  password: z.string().min(8, 'Password must be at least 8 characters')
});

// User schemas
export const createUserSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().optional(),
  role: UserRole.default('CLIENTE'),
  status: UserStatus.default('ACTIVE'),
  tenantId: z.string().uuid('Invalid tenant ID').optional()
});

export const updateUserSchema = z.object({
  email: z.string().email('Invalid email format').optional(),
  name: z.string().min(2, 'Name must be at least 2 characters').optional(),
  phone: z.string().optional(),
  role: UserRole.optional(),
  status: UserStatus.optional()
});

// Profile schemas
export const updateProfileSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').optional(),
  phone: z.string().optional()
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters')
});

export const toggle2FASchema = z.object({
  code: z.string().length(6, 'Two-factor code must be 6 digits')
});

// Tenant schemas
export const createTenantSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  slug: z.string()
    .min(2, 'Slug must be at least 2 characters')
    .max(50, 'Slug must be at most 50 characters')
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  plan: TenantPlan.default('BASIC'),
  status: TenantStatus.default('ACTIVE')
});

export const updateTenantSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').optional(),
  plan: TenantPlan.optional(),
  status: TenantStatus.optional()
});

// ========================================
// FUTURE FEATURES (commented out for now)
// ========================================
// 
// When implementing the full locadora system, uncomment and implement:
// - Customer management schemas
// - Product/Item management schemas  
// - Order management schemas
// - Contract management schemas
// - Payment management schemas
// - Maintenance management schemas
// - Invoice management schemas
// - Report schemas
// - Configuration schemas
//
// These will require additional enums like:
// - OrderStatus, ContractStatus, PaymentMethod, PaymentStatus
// - MaintenanceStatus, ItemStatus, InvoiceStatus
// ========================================