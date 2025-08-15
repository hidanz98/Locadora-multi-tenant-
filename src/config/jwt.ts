import jwt from 'jsonwebtoken';
import { logger } from './logger';

export interface JWTPayload {
  userId: string;
  email: string;
  role: string;
  tenantId: string | null; // tenantId can be null for MASTER
  tokenId: string;
}

export interface RefreshTokenPayload {
  userId: string;
  tokenId: string;
}

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-change-in-production';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'fallback-refresh-secret-change-in-production';

export function generateAccessToken(payload: JWTPayload): string {
  try {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });
  } catch (error) {
    logger.error('Failed to generate access token:', error);
    throw new Error('Failed to generate access token');
  }
}

export function generateRefreshToken(payload: RefreshTokenPayload): string {
  try {
    return jwt.sign(payload, JWT_REFRESH_SECRET, { expiresIn: '7d' });
  } catch (error) {
    logger.error('Failed to generate refresh token:', error);
    throw new Error('Failed to generate refresh token');
  }
}

export function verifyAccessToken(token: string): JWTPayload {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded as JWTPayload;
  } catch (error) {
    logger.error('Failed to verify access token:', error);
    throw new Error('Invalid access token');
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET);
    return decoded as RefreshTokenPayload;
  } catch (error) {
    logger.error('Failed to verify refresh token:', error);
    throw new Error('Invalid refresh token');
  }
}

export function decodeToken(token: string): any {
  return jwt.decode(token);
}