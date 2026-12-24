import type { Request } from 'express';

// contenido del token. Los emitidos antes de que existiera `v` no lo traen: valen como 0.
export interface JwtPayload {
  sub: string;
  email: string;
  v?: number;
}

// lo que JwtStrategy.validate() devuelve y Passport deja en req.user.
export interface AuthUser {
  userId: string;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}
