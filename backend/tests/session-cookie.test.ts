import { afterEach, describe, expect, it } from 'vitest';
import { getSessionCookieSettings } from '../src/utils/session-cookie';

const originalEnvironment = {
  nodeEnv: process.env.NODE_ENV,
  secure: process.env.SESSION_COOKIE_SECURE,
  sameSite: process.env.SESSION_COOKIE_SAME_SITE
};

afterEach(() => {
  if (originalEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnvironment.nodeEnv;

  if (originalEnvironment.secure === undefined) delete process.env.SESSION_COOKIE_SECURE;
  else process.env.SESSION_COOKIE_SECURE = originalEnvironment.secure;

  if (originalEnvironment.sameSite === undefined) delete process.env.SESSION_COOKIE_SAME_SITE;
  else process.env.SESSION_COOKIE_SAME_SITE = originalEnvironment.sameSite;
});

describe('session cookie settings', () => {
  it('honors explicit cross-origin cookie settings outside production mode', () => {
    process.env.NODE_ENV = 'development';
    process.env.SESSION_COOKIE_SECURE = 'true';
    process.env.SESSION_COOKIE_SAME_SITE = 'none';

    expect(getSessionCookieSettings()).toEqual({ secure: true, sameSite: 'none' });
  });

  it('rejects SameSite=None cookies without Secure', () => {
    process.env.NODE_ENV = 'development';
    process.env.SESSION_COOKIE_SECURE = 'false';
    process.env.SESSION_COOKIE_SAME_SITE = 'none';

    expect(() => getSessionCookieSettings()).toThrow('SESSION_COOKIE_SECURE must be true');
  });
});
