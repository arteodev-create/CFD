const { config, prisma } = require('../../../config');
const { decodePostRouteId, encodePostRouteId } = require('../../../utils/PostRouteId');

const SITE_NAME = 'Arteo';
const DEFAULT_DESCRIPTION = 'Arteo Social is an identity-first social platform for creators, communities, and modular digital ownership.';
const DEFAULT_KEYWORDS = 'Arteo, Arteo Social, social network, digital identity, creator platform, modular social protocol';

const RESERVED_USERNAMES = new Set([
    'api',
    'admin',
    'about',
    'algorithms',
    'assets',
    'cdn',
    'flow',
    'home',
    'hot-events',
    'login',
    'plugins',
    'privacy',
    'redirect',
    'register',
    'reset-password',
    'robots.txt',
    'search',
    'settings',
    'sitemap.xml',
    'terms'
]);

const escapeHtml = (value = '') => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const compactText = (value, fallback = DEFAULT_DESCRIPTION, max = 180) => {
    const cleaned = String(value || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return fallback;
    return cleaned.length > max ? `${cleaned.slice(0, max - 3)}...` : cleaned;
};

const getBaseUrl = () => (config.infra.frontendUrl || config.infra.baseUrl || 'https://arteosocial.com').replace(/\/$/, '');

const absoluteUrl = (value) => {
    if (!value) return null;
    if (/^https?:\/\//i.test(value)) return value;
    return `${getBaseUrl()}${value.startsWith('/') ? value : `/${value}`}`;
};

const defaultImage = () => `${getBaseUrl()}/Arteo_Thumnail.jpg`;

const postRouteId = (uuid) => encodePostRouteId(uuid) || uuid;

const findUserByUsername = async (username) => {
    const normalized = String(username || '').replace(/^@+/, '').split('@')[0].trim();
    if (!normalized || RESERVED_USERNAMES.has(normalized.toLowerCase())) return null;

    return prisma.user.findFirst({
        where: {
            username: { equals: normalized, mode: 'insensitive' },
            status: 'ACTIVE',
            deletedAt: null
        },
        select: {
            uuid: true,
            username: true,
            fullName: true,
            bio: true,
            headline: true,
            professionalCategory: true,
            avatar: true,
            coverPhoto: true,
            website: true,
            location: true,
            company: true,
            updatedAt: true,
            createdAt: true
        }
    });
};

const findPostByRouteId = async (id) => {
    const uuid = decodePostRouteId(id) || id;
    if (!uuid) return null;

    return prisma.post.findFirst({
        where: {
            uuid,
            status: 'PUBLISHED',
            visibility: 'PUBLIC',
            deletedAt: null
        },
        select: {
            uuid: true,
            content: true,
            createdAt: true,
            updatedAt: true,
            editedAt: true,
            user: {
                select: {
                    username: true,
                    fullName: true,
                    avatar: true
                }
            },
            media: {
                orderBy: { displayOrder: 'asc' },
                select: {
                    url: true,
                    thumbnailUrl: true,
                    type: true,
                    width: true,
                    height: true
                }
            }
        }
    });
};

const buildJsonLdScript = (jsonLd) => {
    if (!jsonLd) return '';
    return `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`;
};

const buildMetaHtml = ({
    title,
    description = DEFAULT_DESCRIPTION,
    keywords = DEFAULT_KEYWORDS,
    canonical,
    image,
    type = 'website',
    jsonLd
}) => {
    const finalTitle = title === SITE_NAME ? title : `${title} | ${SITE_NAME}`;
    const finalCanonical = canonical || getBaseUrl();
    const finalImage = absoluteUrl(image) || defaultImage();
    const safeTitle = escapeHtml(finalTitle);
    const safeDescription = escapeHtml(description);
    const safeCanonical = escapeHtml(finalCanonical);
    const safeImage = escapeHtml(finalImage);
    const target = safeCanonical;

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}" />
  <meta name="keywords" content="${escapeHtml(keywords)}" />
  <link rel="canonical" href="${safeCanonical}" />
  <meta property="og:type" content="${escapeHtml(type)}" />
  <meta property="og:url" content="${safeCanonical}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDescription}" />
  <meta property="og:site_name" content="${SITE_NAME}" />
  <meta property="og:image" content="${safeImage}" />
  <meta property="og:image:secure_url" content="${safeImage}" />
  <meta property="og:image:type" content="${finalImage.endsWith('.png') ? 'image/png' : 'image/jpeg'}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDescription}" />
  <meta name="twitter:image" content="${safeImage}" />
  ${buildJsonLdScript(jsonLd)}
</head>
<body>
  <main style="font-family: Inter, Arial, sans-serif; padding: 32px;">
    <h1>${safeTitle}</h1>
    <p>${safeDescription}</p>
    <p><a href="${target}">Open on Arteo</a></p>
  </main>
  <script>
    (function () {
      var target = ${JSON.stringify(finalCanonical)};
      try {
        if (window.location.href !== target && window.location.origin !== new URL(target).origin) {
          window.location.replace(target);
        }
      } catch (error) {}
    }());
  </script>
</body>
</html>`;
};

const defaultMeta = (path = '/') => ({
    title: SITE_NAME,
    description: DEFAULT_DESCRIPTION,
    canonical: `${getBaseUrl()}${path}`,
    image: defaultImage(),
    type: 'website'
});

class SeoService {
    static isReservedUsername(username) {
        return RESERVED_USERNAMES.has(String(username || '').toLowerCase());
    }

    static async getProfileMeta(username, mediaType = null) {
        const user = await findUserByUsername(username);
        if (!user) return defaultMeta(`/${username || ''}`);

        const name = user.fullName || user.username;
        const handle = user.username ? `@${user.username}` : '';
        const path = mediaType ? `/${user.username}/${mediaType}` : `/${user.username}`;
        const image = mediaType === 'header_photo'
            ? user.coverPhoto || user.avatar
            : mediaType === 'photo'
                ? user.avatar || user.coverPhoto
                : user.avatar || user.coverPhoto;
        const title = mediaType === 'header_photo'
            ? `${name} header photo`
            : mediaType === 'photo'
                ? `${name} profile photo`
                : `${name}${handle ? ` (${handle})` : ''}`;
        const description = compactText(user.bio || user.headline || user.professionalCategory, `Follow ${name} ${handle} on Arteo.`);

        return {
            title,
            description,
            keywords: `${name}, ${handle}, Arteo profile, social profile, creator profile`,
            canonical: `${getBaseUrl()}${path}`,
            image: absoluteUrl(image) || `${getBaseUrl()}/og/profile/${encodeURIComponent(user.username)}.svg`,
            type: 'profile',
            jsonLd: {
                '@context': 'https://schema.org',
                '@type': 'Person',
                name,
                alternateName: handle || undefined,
                description,
                url: `${getBaseUrl()}/${user.username}`,
                image: absoluteUrl(image) || undefined,
                worksFor: user.company ? { '@type': 'Organization', name: user.company } : undefined,
                jobTitle: user.headline || user.professionalCategory || undefined,
                address: user.location ? { '@type': 'PostalAddress', addressLocality: user.location } : undefined
            }
        };
    }

    static async getPostMeta(username, id, mediaIndex = null) {
        const post = await findPostByRouteId(id);
        if (!post) return defaultMeta(`/${username || 'post'}/status/${id || ''}`);

        const author = post.user || {};
        const authorName = author.fullName || author.username || 'Arteo';
        const routeId = postRouteId(post.uuid);
        const media = Array.isArray(post.media) ? post.media : [];
        const requestedIndex = mediaIndex ? Math.max(0, Number.parseInt(mediaIndex, 10) - 1) : null;
        const activeIndex = requestedIndex !== null && Number.isFinite(requestedIndex)
            ? Math.min(media.length - 1, requestedIndex)
            : null;
        const mediaItem = activeIndex !== null && activeIndex >= 0 ? media[activeIndex] : media.find((item) => item.type === 'IMAGE') || media[0];
        const basePath = `/${author.username || username || 'post'}/status/${routeId}`;
        const path = activeIndex !== null && activeIndex >= 0 ? `${basePath}/photo/${activeIndex + 1}` : basePath;
        const description = compactText(post.content, 'View this post on Arteo.');
        const title = activeIndex !== null && activeIndex >= 0 ? `${authorName} photo ${activeIndex + 1}` : `${authorName} on Arteo`;
        const image = mediaItem?.thumbnailUrl || mediaItem?.url || author.avatar || `${getBaseUrl()}/og/post/${routeId}.svg`;

        return {
            title,
            description,
            keywords: `${authorName}, Arteo post, Arteo Social, social media post`,
            canonical: `${getBaseUrl()}${path}`,
            image: absoluteUrl(image),
            type: 'article',
            jsonLd: {
                '@context': 'https://schema.org',
                '@type': 'SocialMediaPosting',
                headline: `${authorName} on Arteo`,
                articleBody: description,
                datePublished: post.createdAt,
                dateModified: post.editedAt || post.updatedAt || post.createdAt,
                url: `${getBaseUrl()}${path}`,
                image: image ? [absoluteUrl(image)] : undefined,
                author: {
                    '@type': 'Person',
                    name: authorName,
                    alternateName: author.username ? `@${author.username}` : undefined,
                    url: author.username ? `${getBaseUrl()}/${author.username}` : undefined,
                    image: absoluteUrl(author.avatar) || undefined
                },
                publisher: {
                    '@type': 'Organization',
                    name: SITE_NAME,
                    url: getBaseUrl()
                }
            }
        };
    }

    static async getMetaForRequest(req) {
        const path = req.path || '/';
        const parts = path.split('/').filter(Boolean);

        if (path === '/' || path === '/home') return defaultMeta('/home');

        const [username, segment, id, mediaSegment, mediaIndex] = parts;
        if (!username || SeoService.isReservedUsername(username)) return defaultMeta(path);

        if (segment === 'status' && id) {
            return SeoService.getPostMeta(username, id, mediaSegment === 'photo' ? mediaIndex : null);
        }

        if (segment === 'photo' || segment === 'header_photo') {
            return SeoService.getProfileMeta(username, segment);
        }

        if (!segment) return SeoService.getProfileMeta(username);

        return defaultMeta(path);
    }

    static async renderHtml(req) {
        const meta = await SeoService.getMetaForRequest(req);
        return buildMetaHtml(meta);
    }

    static async getProfileOgSvg(username) {
        const user = await findUserByUsername(username);
        const name = user?.fullName || user?.username || 'Arteo';
        const handle = user?.username ? `@${user.username}` : 'Social';
        return SeoService.renderOgSvg({ title: name, subtitle: handle, eyebrow: 'Arteo Profile' });
    }

    static async getPostOgSvg(id) {
        const post = await findPostByRouteId(id);
        const name = post?.user?.fullName || post?.user?.username || 'Arteo';
        return SeoService.renderOgSvg({
            title: name,
            subtitle: compactText(post?.content, 'View this post on Arteo.', 120),
            eyebrow: 'Arteo Post'
        });
    }

    static renderOgSvg({ title, subtitle, eyebrow }) {
        return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0f1419"/>
      <stop offset="0.58" stop-color="#1d2329"/>
      <stop offset="1" stop-color="#e11d24"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1040" cy="110" r="180" fill="#ffffff" opacity="0.08"/>
  <rect x="80" y="80" width="1040" height="470" rx="36" fill="#ffffff" opacity="0.95"/>
  <text x="130" y="155" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="800" fill="#536471">${escapeHtml(eyebrow)}</text>
  <text x="130" y="275" font-family="Inter, Arial, sans-serif" font-size="76" font-weight="900" fill="#0f1419">${escapeHtml(compactText(title, 'Arteo', 42))}</text>
  <foreignObject x="130" y="320" width="880" height="130">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Inter, Arial, sans-serif; font-size: 34px; font-weight: 700; line-height: 1.25; color: #536471;">${escapeHtml(compactText(subtitle, 'Arteo Social', 120))}</div>
  </foreignObject>
  <text x="130" y="500" font-family="Inter, Arial, sans-serif" font-size="34" font-weight="900" fill="#e11d24">arteosocial.com</text>
</svg>`;
    }
}

module.exports = SeoService;
