import { UserRole } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: UserRole;
        tenantId: string | null;
      };
      tokenId?: string;
      tenant?: {
        id: string;
        name: string;
        slug: string;
        plan: string;
        status: string;
      };
    }
  }
}

export {};
