import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { usePostDetail } from '@features/post/model';
import { PostDetailContent } from '@features/post';
import { getImageUrl, getPostRouteId } from '@shared/lib';
import { Lightbox, SEO } from '@shared/ui';
import PageHeader from '@widgets/layout/PageHeader';

const getSiteBaseUrl = () => (
    process.env.REACT_APP_SITE_URL || (window.location.hostname === 'localhost' ? 'https://arteosocial.com' : window.location.origin)
).replace(/\/$/, '');

const compactText = (value?: string, fallback = 'View this post on Arteo.') => {
    const cleaned = value?.replace(/\s+/g, ' ').trim();
    if (!cleaned) return fallback;
    return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
};

const PostDetailPage: React.FC = () => {
    const { t } = useTranslation();
    const { id, mediaIndex } = useParams<{ id: string; mediaIndex?: string }>();
    const navigate = useNavigate();
    const { data: post, isLoading, error: queryError } = usePostDetail(id);
    const author = post?.user || post?.author;
    const authorName = author?.fullName || author?.username || 'Arteo';
    const routeId = post ? getPostRouteId(post.uuid, post.routeId, post.shortId) : id;
    const basePostPath = post && author?.username && routeId ? `/${author.username}/status/${routeId}` : undefined;
    const mediaUrls = post ? [
        ...((post.media || []).map((item) => item.url).filter(Boolean)),
        ...(post.gifUrl ? [post.gifUrl] : [])
    ] : [];
    const requestedMediaIndex = mediaIndex ? Number.parseInt(mediaIndex, 10) - 1 : null;
    const selectedMediaIndex = requestedMediaIndex !== null && Number.isFinite(requestedMediaIndex)
        ? Math.max(0, Math.min(mediaUrls.length - 1, requestedMediaIndex))
        : null;
    const isMediaRoute = selectedMediaIndex !== null && mediaUrls.length > 0;
    const [activeMediaIndex, setActiveMediaIndex] = React.useState<number | null>(selectedMediaIndex);

    React.useEffect(() => {
        setActiveMediaIndex(selectedMediaIndex);
    }, [selectedMediaIndex]);

    const seoMediaIndex = isMediaRoute && activeMediaIndex !== null
        ? Math.max(0, Math.min(mediaUrls.length - 1, activeMediaIndex))
        : null;
    const canonicalPath = seoMediaIndex !== null && basePostPath ? `${basePostPath}/photo/${seoMediaIndex + 1}` : basePostPath;
    const canonical = canonicalPath ? `${getSiteBaseUrl()}${canonicalPath}` : undefined;
    const description = compactText(post?.content);
    const previewText = compactText(post?.content, 'Post');
    const mediaImage = seoMediaIndex !== null
        ? mediaUrls[seoMediaIndex]
        : post?.media?.find((item) => item.type === 'image')?.url || post?.linkPreview?.image || post?.gifUrl || author?.avatar;
    const seoImage = mediaImage ? (getImageUrl(mediaImage) || undefined) : undefined;
    const mediaTitle = seoMediaIndex !== null
        ? `${authorName} photo ${seoMediaIndex + 1} on Arteo`
        : t('titles.post_title', {
            name: authorName,
            preview: previewText.substring(0, 70)
        });

    return (
        <>
            {post && (
                <SEO
                    title={mediaTitle}
                    description={description}
                    keywords={`${authorName}, Arteo post, Arteo Social, social media post`}
                    canonical={canonical}
                    image={seoImage}
                    type="article"
                    jsonLd={{
                        '@context': 'https://schema.org',
                        '@type': 'SocialMediaPosting',
                        headline: `${authorName} on Arteo`,
                        articleBody: description,
                        datePublished: post.createdAt,
                        dateModified: post.editedAt || post.createdAt,
                        url: canonical,
                        image: seoImage ? [seoImage] : undefined,
                        author: {
                            '@type': 'Person',
                            name: authorName,
                            alternateName: author?.username ? `@${author.username}` : undefined,
                            url: author?.username ? `${getSiteBaseUrl()}/${author.username}` : undefined,
                            image: author?.avatar ? getImageUrl(author.avatar) : undefined
                        },
                        publisher: {
                            '@type': 'Organization',
                            name: 'Arteo',
                            url: getSiteBaseUrl()
                        }
                    }}
                />
            )}

            <PageHeader
                title={isLoading ? t('post.loading') : t('titles.post')}
                showBackButton={true}
                onBackClick={() => navigate(-1)}
                size="small"
            />

            <PostDetailContent
                post={post}
                isLoading={isLoading}
                hasError={!!queryError}
                notFoundTitle={t('post.not_found')}
                notFoundMessage={t('post.not_found_desc')}
            />

            {post && isMediaRoute && selectedMediaIndex !== null && basePostPath && (
                <Lightbox
                    isOpen
                    onClose={() => navigate(basePostPath, { replace: true })}
                    mediaUrls={mediaUrls}
                    initialIndex={selectedMediaIndex}
                    pageUrlBuilder={(index) => `${basePostPath}/photo/${index + 1}`}
                    onIndexChange={setActiveMediaIndex}
                />
            )}
        </>
    );
};

export default PostDetailPage;
