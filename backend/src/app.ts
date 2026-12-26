import express, { Express, Request, Response } from 'express';
import cors from 'cors';
import session, { Store } from 'express-session';
import logger, { errorLogger, requestLogger } from './logger';
import { csrfProtection } from './middleware/csrf';
import authRoutes from './routes/auth';
import expenseRoutes from './routes/expenses';
import investmentRoutes from './routes/investments';
import financialPlanRoutes from './routes/financialPlan';
import { getSessionCookieSettings, SessionCookieSameSite } from './utils/session-cookie';

export interface AppOptions {
  sessionStore: Store;
  sessionSecret?: string;
  corsOrigins?: string[];
  cookieSecure?: boolean;
  cookieSameSite?: SessionCookieSameSite;
}

export function configuredCorsOrigins(): string[] {
  const configured = process.env.CORS_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean);
  if (configured?.length) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('CORS_ORIGINS must be configured in production');
  }
  return ['http://localhost:4200'];
}

export function createApp(options: AppOptions): Express {
  const secret = options.sessionSecret ?? process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('SESSION_SECRET must contain at least 32 characters in production');
    }
  }
  const sessionSecret = secret && secret.length >= 32
    ? secret
    : 'development-only-session-secret-change-before-deploy';
  const origins = options.corsOrigins ?? configuredCorsOrigins();
  const defaultCookieSettings = getSessionCookieSettings();
  const cookieSecure = options.cookieSecure ?? defaultCookieSettings.secure;
  const cookieSameSite = options.cookieSameSite ?? defaultCookieSettings.sameSite;

  if ((process.env.NODE_ENV === 'production' || cookieSameSite === 'none') && !cookieSecure) {
    throw new Error('Secure session cookies are required for production and SameSite=None');
  }

  const app = express();
  if (cookieSecure) {
    app.set('trust proxy', 1);
  }

  app.use(cors({
    origin: (origin, callback) => {
      callback(null, !origin || origins.includes(origin));
    },
    credentials: true
  }));
  app.use(express.json({ limit: '64kb' }));
  app.use(session({
    name: 'fintrack.sid',
    secret: sessionSecret,
    store: options.sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: cookieSecure,
      sameSite: cookieSameSite,
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  }));
  app.use((req, res, next) => {
    const origin = req.get('origin');
    if (origin && !origins.includes(origin) && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      res.status(403).json({ code: 'ORIGIN_NOT_ALLOWED', error: 'Request origin is not allowed' });
      return;
    }
    next();
  });
  app.use(csrfProtection(sessionSecret));
  app.use(requestLogger);

  app.use('/api/auth', authRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/investments', investmentRoutes);
  app.use('/api/financial-plan', financialPlanRoutes);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'Resource not found' });
  });

  app.use(errorLogger);
  app.use((err: { status?: number; type?: string }, _req: Request, res: Response, _next: (error?: unknown) => void) => {
    const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
    const code = status === 400 ? 'INVALID_REQUEST' : 'INTERNAL_ERROR';
    const message = status === 400 ? 'Invalid request' : 'An unexpected error occurred';

    logger.error('Unhandled request error', { status, type: err.type });
    res.status(status).json({ code, error: message });
  });

  return app;
}
