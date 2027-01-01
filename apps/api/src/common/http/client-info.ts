import type { Request } from 'express';

export interface ClientInfo {
  userAgent: string | null;
  ip: string | null;
}

export function clientInfo(req: Request): ClientInfo {
  return { userAgent: req.get('user-agent')?.slice(0, 255) ?? null, ip: req.ip ?? null };
}
