import express from 'express';
import { adminAuth } from './lib/firestore-admin';
import { isMockEnv } from '../config/env';
export { isMockEnv };

export async function verifyThreadOwnership(req: express.Request, expectedThreadId?: string): Promise<string> {
  if (isMockEnv()) {
    if (expectedThreadId) return expectedThreadId;
    const authHeader = req.headers?.authorization;
    if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split('Bearer ')[1]?.trim();
      if (token) return token;
    }
    return 'thread-' + Date.now();
  }

  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.split('Bearer ')[1] : undefined;

  if (!token) {
    throw new Error('UNAUTHORIZED');
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    // In personal tool mode, threadId is always the uid
    if (expectedThreadId && decodedToken.uid !== expectedThreadId) {
      throw new Error('FORBIDDEN');
    }
    return decodedToken.uid;
  } catch (error: any) {
    throw new Error(error.message === 'FORBIDDEN' ? 'FORBIDDEN' : 'UNAUTHORIZED');
  }
}

export async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): Promise<any> {
  try {
    const uid = await verifyThreadOwnership(req);
    (req as any).user = { uid };
    next();
  } catch (error: any) {
    if (error.message === 'FORBIDDEN') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    return res.status(401).json({ error: 'Unauthorized' });
  }
}
