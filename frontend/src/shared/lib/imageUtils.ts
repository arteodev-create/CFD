/**
 * Image URL helpers for avatars and media.
 * Supports full external URLs and local server paths.
 */

const getBaseUrl = () => {
    if (typeof window === 'undefined') return 'https://api.arteosocial.com';
    const apiBase = process.env.REACT_APP_API_URL || 'https://api.arteosocial.com/api';
    return apiBase.replace(/\/api$/, '');
};

const SERVER_URL = getBaseUrl();
const STORAGE_PUBLIC_MARKER = '/storage/v1/object/public/';

const encodePathSegment = (value: string) => encodeURIComponent(value).replace(/%2F/g, '/');

const getSupabaseBucketName = (): string | null => {
    const cdnUrl = process.env.REACT_APP_S3_CDN_URL;
    if (!cdnUrl) return null;

    const decodedCdnUrl = decodeURIComponent(cdnUrl.replace(/\/$/, ''));
    const markerIndex = decodedCdnUrl.indexOf(STORAGE_PUBLIC_MARKER);
    if (markerIndex === -1) return null;

    return decodedCdnUrl.slice(markerIndex + STORAGE_PUBLIC_MARKER.length) || null;
};

const getSupabaseStorageProxyUrl = (value: string): string | null => {
    const decodedValue = decodeURIComponent(value.trim());
    const cdnUrl = process.env.REACT_APP_S3_CDN_URL;
    const decodedCdnUrl = cdnUrl ? decodeURIComponent(cdnUrl.replace(/\/$/, '')) : null;
    const bucketName = getSupabaseBucketName();

    const buildProxyUrl = (key: string) => `${SERVER_URL}/api/cdn/${encodePathSegment(key)}`;

    if (decodedCdnUrl && decodedValue.startsWith(`${decodedCdnUrl}/`)) {
        const key = decodedValue.slice(decodedCdnUrl.length + 1);
        return key ? buildProxyUrl(key) : null;
    }

    const publicIndex = decodedValue.indexOf(STORAGE_PUBLIC_MARKER);
    if (publicIndex === -1) return null;

    const pathAfterMarker = decodedValue.slice(publicIndex + STORAGE_PUBLIC_MARKER.length);
    if (!pathAfterMarker) return null;

    if (bucketName && pathAfterMarker.startsWith(`${bucketName}/`)) {
        return buildProxyUrl(pathAfterMarker.slice(bucketName.length + 1));
    }

    const firstSlash = pathAfterMarker.indexOf('/');
    if (firstSlash === -1) return null;
    return buildProxyUrl(pathAfterMarker.slice(firstSlash + 1));
};

export const getImageUrl = (path: string | null | undefined): string | null => {
    if (!path || path.trim() === '' || path.startsWith('nucleus:')) {
        return null;
    }

    let trimmedPath = path.trim();
    const supabaseProxyUrl = getSupabaseStorageProxyUrl(trimmedPath);
    if (supabaseProxyUrl) return supabaseProxyUrl;

    // 1. Return early for full URLs, Blob URLs, and Data URIs.
    if (
        trimmedPath.startsWith('http://') || 
        trimmedPath.startsWith('https://') || 
        trimmedPath.startsWith('blob:') || 
        trimmedPath.startsWith('data:')
    ) {
        return trimmedPath;
    }

    // 2. CDN REWRITE LOGIC (Optional for internal paths)
    const S3_CDN_URL = process.env.REACT_APP_S3_CDN_URL;
    const isS3 = trimmedPath.includes('s3.ap-southeast-2.amazonaws.com') || 
                 trimmedPath.includes('.s3.') ||
                 trimmedPath.includes('/s3/');

    if (S3_CDN_URL && isS3) {
        try {
            let key = '';
            if (trimmedPath.includes('/s3/')) {
                key = trimmedPath.split('/s3/')[1];
            } else {
                key = trimmedPath; // Fallback
            }
            const cleanCdnBase = S3_CDN_URL.endsWith('/') ? S3_CDN_URL.slice(0, -1) : S3_CDN_URL;
            return `${cleanCdnBase}/${key}`;
        } catch (e) {
            console.error('[getImageUrl] ERROR REWRITING:', e);
        }
    }

    // 3. Resolve relative paths against SERVER_URL.
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${SERVER_URL}${cleanPath}`;
};
