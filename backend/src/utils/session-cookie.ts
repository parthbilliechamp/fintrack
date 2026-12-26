export type SessionCookieSameSite = 'lax' | 'strict' | 'none';

export interface SessionCookieSettings {
  secure: boolean;
  sameSite: SessionCookieSameSite;
}

export function getSessionCookieSettings(): SessionCookieSettings {
  const isProduction = process.env.NODE_ENV === 'production';
  const secureSetting = process.env.SESSION_COOKIE_SECURE?.trim().toLowerCase();
  let secure = isProduction;

  if (secureSetting !== undefined) {
    if (secureSetting !== 'true' && secureSetting !== 'false') {
      throw new Error('SESSION_COOKIE_SECURE must be true or false');
    }
    secure = secureSetting === 'true';
  }

  const sameSiteSetting = process.env.SESSION_COOKIE_SAME_SITE?.trim().toLowerCase();
  let sameSite: SessionCookieSameSite = isProduction ? 'none' : 'lax';

  if (sameSiteSetting !== undefined) {
    if (sameSiteSetting === 'lax' || sameSiteSetting === 'strict' || sameSiteSetting === 'none') {
      sameSite = sameSiteSetting;
    } else {
      throw new Error('SESSION_COOKIE_SAME_SITE must be lax, strict, or none');
    }
  }

  if (isProduction && !secure) {
    throw new Error('SESSION_COOKIE_SECURE must be true in production');
  }
  if (sameSite === 'none' && !secure) {
    throw new Error('SESSION_COOKIE_SECURE must be true when SESSION_COOKIE_SAME_SITE is none');
  }

  return { secure, sameSite };
}
