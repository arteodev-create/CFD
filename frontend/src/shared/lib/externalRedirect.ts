const REDIRECT_PATH = '/redirect';

export const normalizeExternalUrl = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withProtocol);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
};

export const isSameOriginUrl = (value: string) => {
  if (typeof window === 'undefined') return false;
  try {
    return new URL(value, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
};

export const getExternalRedirectUrl = (value: string | null | undefined) => {
  const normalizedUrl = normalizeExternalUrl(value);
  if (!normalizedUrl) return '#';
  if (isSameOriginUrl(normalizedUrl)) return normalizedUrl;
  return `${REDIRECT_PATH}?url=${encodeURIComponent(normalizedUrl)}`;
};

export const getExternalHostname = (value: string | null | undefined) => {
  const normalizedUrl = normalizeExternalUrl(value);
  if (!normalizedUrl) return '';
  try {
    return new URL(normalizedUrl).hostname.replace(/^www\./i, '');
  } catch {
    return normalizedUrl;
  }
};
