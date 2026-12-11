import type { Request } from 'express';

// lo que JwtStrategy.validate() devuelve y Passport deja en req.user.
export interface AuthUser {
  userId: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}
