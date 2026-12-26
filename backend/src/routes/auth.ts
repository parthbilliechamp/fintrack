import { Router, Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { User } from '../database/models';
import { issueCsrfToken } from '../middleware/csrf';
import logger from '../logger';
import { getSessionCookieSettings } from '../utils/session-cookie';

const router = Router();
const sessionSecret = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32
  ? process.env.SESSION_SECRET
  : 'development-only-session-secret-change-before-deploy';

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({ code: 'RATE_LIMITED', error: 'Too many attempts. Please try again later.' });
  }
});

function regenerateSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate(error => error ? reject(error) : resolve());
  });
}

function saveSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.save(error => error ? reject(error) : resolve());
  });
}

function userResponse(user: InstanceType<typeof User>): { id: string; email: string; name: string } {
  return {
    id: user._id,
    email: user.email,
    name: user.name
  };
}

router.get('/csrf', (req: Request, res: Response) => {
  const token = issueCsrfToken(req, sessionSecret);
  req.session.save(error => {
    if (error) {
      logger.error('Failed to initialize CSRF session');
      res.status(500).json({ code: 'INTERNAL_ERROR', error: 'Unable to initialize request security' });
      return;
    }
    res.status(200).json({ token });
  });
});

router.post('/register', authRateLimit, async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || typeof name !== 'string') {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Email, password, and name are required' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedName = name.trim();
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Enter a valid email address' });
      return;
    }
    if (password.length < 12 || password.length > 128) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Password must be between 12 and 128 characters' });
      return;
    }
    if (!normalizedName || normalizedName.length > 100) {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Name must be between 1 and 100 characters' });
      return;
    }

    const user = new User({ email: normalizedEmail, password, name: normalizedName });
    await user.save();
    await regenerateSession(req);
    req.session.userId = user._id;
    await saveSession(req);

    logger.info('User registered successfully', { userId: user._id });
    res.status(201).json(userResponse(user));
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      res.status(409).json({ code: 'EMAIL_ALREADY_REGISTERED', error: 'An account with this email already exists' });
      return;
    }
    logger.error('Registration failed', { error: (error as Error).message });
    res.status(500).json({ code: 'INTERNAL_ERROR', error: 'Registration failed' });
  }
});

router.post('/login', authRateLimit, async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ code: 'VALIDATION_ERROR', error: 'Email and password are required' });
      return;
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() });
    if (!user || !(await user.comparePassword(password))) {
      res.status(401).json({ code: 'INVALID_CREDENTIALS', error: 'Invalid email or password' });
      return;
    }

    await regenerateSession(req);
    req.session.userId = user._id;
    await saveSession(req);

    logger.info('User logged in successfully', { userId: user._id });
    res.status(200).json(userResponse(user));
  } catch (error) {
    logger.error('Login failed', { error: (error as Error).message });
    res.status(500).json({ code: 'INTERNAL_ERROR', error: 'Login failed' });
  }
});

router.get('/session', async (req: Request, res: Response) => {
  try {
    if (!req.session.userId) {
      res.status(401).json({ code: 'UNAUTHENTICATED', error: 'Authentication required' });
      return;
    }

    const user = await User.findById(req.session.userId);
    if (!user) {
      req.session.destroy(() => undefined);
      res.status(401).json({ code: 'UNAUTHENTICATED', error: 'Authentication required' });
      return;
    }

    res.status(200).json(userResponse(user));
  } catch (error) {
    logger.error('Session lookup failed', { error: (error as Error).message });
    res.status(500).json({ code: 'INTERNAL_ERROR', error: 'Unable to restore session' });
  }
});

router.post('/logout', (req: Request, res: Response) => {
  req.session.destroy(error => {
    if (error) {
      logger.error('Logout failed', { error: error.message });
      res.status(500).json({ code: 'INTERNAL_ERROR', error: 'Logout failed' });
      return;
    }
    const cookieSettings = getSessionCookieSettings();
    res.clearCookie('fintrack.sid', {
      httpOnly: true,
      secure: cookieSettings.secure,
      sameSite: cookieSettings.sameSite,
      path: '/'
    });
    res.status(204).end();
  });
});

export default router;
