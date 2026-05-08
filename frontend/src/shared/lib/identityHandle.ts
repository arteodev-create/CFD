const DEFAULT_IDENTITY_DOMAIN = 'arteosocial.com';

export const formatIdentityHandle = (user?: {
  username?: string | null;
  handle?: string | null;
  identityDomain?: string | null;
  domain?: string | null;
} | null) => {
  if (!user) return '@user@arteosocial.com';
  if (user.handle) return user.handle;
  const username = String(user.username || 'user').replace(/^@/, '');
  const domain = String(user.identityDomain || user.domain || DEFAULT_IDENTITY_DOMAIN).replace(/^@/, '');
  return `@${username}@${domain}`;
};
