import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { NextFunction, Request, Response } from 'express';

const CSRF_HEADER = 'x-csrf-token';

function createToken(sessionId: string, nonce: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`${sessionId}:${nonce}`)
    .digest('hex');
}

export function issueCsrfToken(req: Request, secret: string): string {
  req.session.csrfNonce = randomBytes(32).toString('hex');
  return createToken(req.sessionID, req.session.csrfNonce, secret);
}

export function csrfProtection(secret: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) {
      next();
      return;
    }

    const nonce = req.session.csrfNonce;
    const supplied = req.get(CSRF_HEADER);
    if (!nonce || !supplied) {
      res.status(403).json({ code: 'CSRF_INVALID', error: 'A valid CSRF token is required' });
      return;
    }

    const expected = Buffer.from(createToken(req.sessionID, nonce, secret));
    const actual = Buffer.from(supplied);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      res.status(403).json({ code: 'CSRF_INVALID', error: 'A valid CSRF token is required' });
      return;
    }

    next();
  };
}
