const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COMPACT_UUID_PATTERN = /^[0-9a-f]{32}$/i;

export const encodePostRouteId = (uuid?: string | null): string | undefined => {
  if (!uuid) return undefined;
  const compact = uuid.replace(/-/g, '').toLowerCase();
  if (!COMPACT_UUID_PATTERN.test(compact)) return undefined;
  return `p${BigInt(`0x${compact}`).toString(36)}`;
};

export const getPostRouteId = (
  uuid?: string | null,
  routeId?: string | null,
  shortId?: string | null
): string | undefined => {
  if (routeId) return routeId;
  const encoded = encodePostRouteId(uuid);
  if (encoded) return encoded;
  if (uuid && UUID_PATTERN.test(uuid)) return uuid;
  return shortId || uuid || undefined;
};
