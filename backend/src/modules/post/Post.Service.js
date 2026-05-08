const Logger = require('../../infra/logging/Logger.Service');
const CacheService = require('../../infra/cache/Cache.Service');
const PostRepository = require('./Post.Repository');
const PostInteractionRepository = require('./PostInteraction.Repository');
const { AppError, NotFoundError, AuthorizationError } = require('../../core/Errors');
const { eventEmitter, EVENTS } = require('../../events');
const { POST_TYPES, EPHEMERAL_POST_TTL, MEDIA_TYPES } = require('../../core/Constants');

// Platform Engines
const HashtagService = require('./Hashtag.Service');
const TopicClassifierService = require('./TopicClassifier.Service');
const AlgorithmService = require('../feed/Algorithm.Service');
const IdentificationService = require('../identity/Identification.Service');
const IdentificationRepository = require('../identity/Identification.Repository');
const MediaService = require('../media/Media.Service');
const { createDevPost, isDevPostUuid } = require('./DevPost.Fixture');
const PollService = require('./Poll.Service');
const { decodePostRouteId } = require('../../utils/PostRouteId');
const prisma = require('../../config/Prisma.Client');

/**
 * PostService: Central Hub for Post-related business logic.
 * Refactored for ABS v14.1 Platinum Compliance (Human Core).
 */
class PostService {
    /**
     * Resolves a flexible identifier (partial or full) to a canonical UUID.
     */
    async resolveId(idOrUuid) {
        if (!idOrUuid) return null;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrUuid);
        if (isUuid) return idOrUuid;
        const decodedRouteUuid = decodePostRouteId(idOrUuid);
        if (decodedRouteUuid) return decodedRouteUuid;
        const compactMatch = /^p([0-9a-z]+)$/i.exec(idOrUuid);
        if (compactMatch) {
            const suffix = parseInt(compactMatch[1], 36).toString(16).padStart(8, '0');
            return await PostRepository.findByPartialUuid(suffix, { mode: 'suffix', preferTopLevel: true });
        }
        
        return await PostRepository.findByPartialUuid(idOrUuid);
    }

    /**
     * Main algorithm-driven feed retrieval.
     */
    async getFeed(currentUserId, options = {}) {
        const { page = 1, limit = 20, location, sort } = options;
        let activeAlgo = null;
        const bypassAlgorithm = options.algorithmId === '-1';
        
        if (options.algorithmId && !bypassAlgorithm) {
            activeAlgo = await AlgorithmService.getAlgorithmForFeed(options.algorithmId, currentUserId);
            if (!activeAlgo) {
                throw new NotFoundError('Algorithm');
            }
        }

        if (!activeAlgo && !options.algorithmId && !bypassAlgorithm && currentUserId) {
            activeAlgo = await AlgorithmService.getActiveAlgorithm(currentUserId);
            if (activeAlgo) options.algorithmId = activeAlgo.uuid || activeAlgo.name;
        }

        if (activeAlgo) {
            const randomWindow = Number(activeAlgo.feedControls?.randomWindowSeconds || 0);
            const randomBucket = randomWindow > 0 ? `:${Math.floor(Date.now() / (randomWindow * 1000))}` : '';
            options.algorithmSignature = `rank-v4:${activeAlgo.uuid}:${JSON.stringify(activeAlgo.pipeline || []).length}${randomBucket}`;
        }

        // ABS v14.1 Platinum: Khi chọn thuật toán hoặc Topic cụ thể (Forum), 
        // ưu tiên phạm vi Discovery (Global) để người dùng thấy được toàn bộ nội dung.
        if ((options.algorithmId && !bypassAlgorithm) || options.topic) {
            options.includeGlobal = true;
        }

        if (bypassAlgorithm) {
            options.includeGlobal = true;
        }

        const cacheUserId = bypassAlgorithm ? null : currentUserId;
        const cacheKey = CacheService.generateFeedKey(cacheUserId, options);
        // Tối ưu: Sử dụng SWR để đảm bảo tốc độ phản hồi tối đa
        try {
            return await this._getOrComputeSWR(cacheKey, async () => {
            // ABS v15.0 Platinum: Fetch a larger buffer (3x limit) to ensure 
            // the algorithm has enough variety to return a full page after diversification.
            const fetchLimit = activeAlgo ? limit * 2 : limit;
            const skip = (page - 1) * limit; // Correct chronological anchor

            const { posts, total } = await PostRepository.findFeed({
                userId: bypassAlgorithm ? null : currentUserId,
                page,
                limit: fetchLimit,
                skip,
                location,
                topic: options.topic,
                sort,
                includeGlobal: !!options.includeGlobal
            });

            const sortedPosts = bypassAlgorithm
                ? posts
                : await AlgorithmService.sortPostsByAlgorithm(posts, currentUserId, { userLocation: location, algorithm: activeAlgo });
            
            // Return only the requested 'limit' amount to the frontend
            const finalPosts = sortedPosts.slice(0, limit);

            return {
                posts: finalPosts,
                pagination: { total, pages: Math.ceil(total / limit), page, limit }
            };
        }, 30);
        } catch (error) {
            if (error?.isOperational) {
                throw error;
            }
            Logger.warn('[PostService:getFeed] Falling back to local dev post:', error.message);
            return {
                posts: [createDevPost()],
                pagination: { total: 1, pages: 1, page, limit, hasNext: false, hasPrev: false }
            };
        }
    }

    /**
     * Retrieval engine for a specific user's posts.
     */
    async getUserPosts(identifier, currentUserId = null, options = {}) {
        const { page = 1, limit = 20, tab = 'posts' } = options;
        
        // Identity Resolution: Resolve username (@) or partial ID to full UUID
        const targetUuid = await this._resolveUserUuid(identifier);
        if (!targetUuid) return { posts: [], pagination: { total: 0, page, limit } };

        const cacheKey = `posts:user:${targetUuid}:tab:${tab}:p:${page}:${currentUserId || 'anon'}`;
        return this._getOrComputeSWR(cacheKey, async () => {
            const result = await PostRepository.findByUserId({ userId: targetUuid, currentUserId, page, limit, tab });
            return { posts: result.posts, pagination: { total: result.total, page, limit } };
        }, 60);
    }

    /**
     * Creation engine for all post types.
     */
    async create(userId, data, mediaFiles = []) {
        // 1. Content Safety & Metadata

        // 2. Classify Post Type & Expiry
        const finalType = this._resolveFinalType(data);
        const expiresAt = data.isEphemeral ? new Date(Date.now() + EPHEMERAL_POST_TTL) : null;
        
        // 3. Normalize Media
        const mediaData = this._normalizeMedia(mediaFiles, data.gifUrl);

        // 4. Abuse Safety
        await this._runCreateSpamGuard(userId, { ...data, type: finalType, mediaData });
        const topicResolution = await TopicClassifierService.resolveForPost(userId, data.content, {
            explicitTopic: data.topic,
            type: finalType
        });
        const topic = topicResolution.topic;
        const topicId = topicResolution.topicId;

        // 5. Persistence
        const post = await PostRepository.createWithTransaction({
            userId, content: data.content, type: finalType, visibility: data.visibility, 
            parentId: data.parentId, originalPostId: data.originalPostId, 
            topic, topicId, location: data.location, isEphemeral: !!expiresAt, expiresAt,
            threadIndex: data.threadIndex, threadTotal: data.threadTotal
        }, mediaData);

        if (topicId) {
            TopicClassifierService.incrementPostCount(topicId).catch(() => {});
            TopicClassifierService.refreshChannelTopic(userId).catch(() => {});
        }

        if (data.poll) {
            await PollService.createPoll(post.uuid, data.poll);
        }

        // 6. Lifecycle Orchestration
        this._processPostLifecycle(userId, post, data.content).catch(e => Logger.error('[PostService:Lifecycle] Error:', e));

        return await PostRepository.findDetailed(post.uuid, userId);
    }

    /**
     * Retrieval engine for comments.
     */
    async getComments(postId, currentUserId = null, options = {}) {
        const page = Number(options.page) || 1;
        const limit = Number(options.limit) || 20;
        const { comments, total } = await PostRepository.findReplies(postId, currentUserId, limit, (page - 1) * limit);
        
        return { comments, pagination: { total, page, limit } };
    }

    async updatePost(uuid, userId, data = {}) {
        const post = await PostRepository.findByUuid(uuid);
        if (!post) throw new NotFoundError('Post');
        if (post.userId !== userId) throw new AuthorizationError();

        const content = typeof data.content === 'string' ? data.content.trim() : null;
        const topic = typeof data.topic === 'string' ? data.topic.trim() : undefined;
        const topicRow = topic !== undefined && topic
            ? await TopicClassifierService.ensureTopic(topic)
            : null;

        if (!content) {
            throw new AppError('Post content is required.', 400);
        }

        await this._ensureEditHistoryTable();
        if ((post.content || '') !== content) {
            await prisma.$executeRaw`
                INSERT INTO post_edit_history (post_id, editor_id, previous_content, next_content)
                VALUES (${uuid}::uuid, ${userId}::uuid, ${post.content || ''}, ${content})
            `;
        }

        await PostRepository.model.update({
            where: { uuid },
            data: {
                content,
                ...(topic !== undefined ? { topic: topic || null, topicId: topicRow?.uuid || null } : {}),
                isEdited: true,
                editedAt: new Date()
            }
        });

        await Promise.all([
            CacheService.invalidatePostCache(uuid),
            CacheService.invalidateFeedPatterns(userId),
            CacheService.invalidateDiscoveryCache()
        ]).catch(e => Logger.error('[PostService:UpdateCache] Error:', e));

        this._processMentions(uuid, userId, content).catch(e => Logger.warn('[PostService:UpdateMentions] Error:', e.message));
        eventEmitter.emit(EVENTS.POST.UPDATED || 'post_updated', { postId: uuid, userId });

        return await PostRepository.findDetailed(uuid, userId);
    }

    async getEditHistory(uuid, userId) {
        const post = await PostRepository.findByUuid(uuid);
        if (!post) throw new NotFoundError('Post');
        if (post.userId !== userId) throw new AuthorizationError();

        await this._ensureEditHistoryTable();
        const rows = await prisma.$queryRaw`
            SELECT uuid::text, previous_content, next_content, created_at
            FROM post_edit_history
            WHERE post_id = ${uuid}::uuid
            ORDER BY created_at DESC
            LIMIT 20
        `;
        return rows.map(row => ({
            uuid: row.uuid,
            previousContent: row.previous_content,
            nextContent: row.next_content,
            createdAt: row.created_at
        }));
    }

    async _ensureEditHistoryTable() {
        await prisma.$executeRawUnsafe(`
            CREATE EXTENSION IF NOT EXISTS pgcrypto;
            CREATE TABLE IF NOT EXISTS post_edit_history (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                post_id UUID NOT NULL REFERENCES posts(uuid) ON DELETE CASCADE,
                editor_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                previous_content TEXT,
                next_content TEXT,
                created_at TIMESTAMP NOT NULL DEFAULT NOW()
            );
            CREATE INDEX IF NOT EXISTS post_edit_history_post_id_created_at_idx
                ON post_edit_history(post_id, created_at DESC);
        `);
    }

    /**
     * Retrieval helper for detailed post data.
     */
    async getPostWithRelationships(uuid, currentUserId = null) {
        if (!uuid) throw new NotFoundError('Post reference missing');
        if (isDevPostUuid(uuid)) return createDevPost();
        
        const cacheKey = `post:${uuid}:${currentUserId || 'anon'}:fast-detail`;
        const cached = await CacheService.get(cacheKey);
        if (cached) return cached;

        const post = await PostRepository.findDetailedFast(uuid, currentUserId);
        if (!post) throw new NotFoundError('Post');

        // Cache ngắn hạn cho chi tiết bài viết (1 phút)
        CacheService.set(cacheKey, post, 60).catch(() => {});
        return post;
    }

    /**
     * Professional removal (Soft-Delete).
     */
    async softDelete(uuid, userId) {
        const post = await PostRepository.findDetailed(uuid);
        if (!post) throw new NotFoundError('Post');
        if (post.userId !== userId) throw new AuthorizationError();

        await PostRepository.softDelete(uuid);
        
        // Comprehensive Cache Invalidation
        Promise.all([
            CacheService.invalidatePostCache(uuid),
            CacheService.invalidateFeedPatterns(userId),
            CacheService.invalidateDiscoveryCache()
        ]).catch(e => Logger.error('[PostService:PurgeCache] Error:', e));

        eventEmitter.emit(EVENTS.POST.DELETED, { postId: uuid, userId });
        Logger.info(`[PostService:Purged] Post ${uuid} by author ${userId}`);
    }

    /**
     * Toggles 'Like' state on a post.
     */
    async toggleLike(postId, userId) {
        if (isDevPostUuid(postId)) {
            return { action: 'like', likeCount: 0 };
        }

        await this._runInteractionSafeguards(userId);
        
        const post = await PostRepository.findByUuid(postId);
        if (!post) throw new NotFoundError('Post');

        const hasLiked = await PostInteractionRepository.hasLiked(userId, postId);
        let action = 'like';

        try {
            if (hasLiked) {
                await PostInteractionRepository.deleteLike(userId, postId);
                action = 'unlike';
            } else {
                await PostInteractionRepository.createLike(userId, postId);
                action = 'like';
            }
        } catch (error) {
            // If a race condition occurs, we just refresh the status and return successfully
            Logger.warn(`[PostService:ToggleLike] Race condition handled for user ${userId} on post ${postId}`);
            const currentStatus = await PostInteractionRepository.hasLiked(userId, postId);
            action = currentStatus ? 'like' : 'unlike';
        }

        const updated = await PostRepository.findByUuid(postId);
        const stats = { 
            action, userId, 
            likeCount: updated.stats.likeCount,
            authorId: post.userId 
        };

        if (action === 'unlike') {
            eventEmitter.emit(EVENTS.POST.UNLIKED, { postId, stats });
        } else {
            eventEmitter.emit(EVENTS.POST.LIKED, { postId, stats });
        }

        // Tối ưu hiệu năng: Invalidate cache để UI cập nhật số liệu mới nhất
        CacheService.invalidatePostCache(postId).catch(() => {});
        CacheService.invalidateFeedPatterns(userId).catch(() => {});

        return { action, likeCount: stats.likeCount };
    }

    async setLike(postId, userId, shouldLike) {
        if (isDevPostUuid(postId)) {
            return { action: shouldLike ? 'like' : 'unlike', likeCount: 0, isLiked: shouldLike };
        }

        await this._runInteractionSafeguards(userId);

        const post = await PostRepository.findByUuid(postId);
        if (!post) throw new NotFoundError('Post');

        if (shouldLike) {
            await PostInteractionRepository.createLike(userId, postId);
        } else {
            await PostInteractionRepository.deleteLike(userId, postId);
        }

        const updated = await PostRepository.findByUuid(postId);
        const likeCount = updated?.stats?.likeCount || 0;
        const action = shouldLike ? 'like' : 'unlike';
        const stats = { action, userId, likeCount, authorId: post.userId };

        eventEmitter.emit(shouldLike ? EVENTS.POST.LIKED : EVENTS.POST.UNLIKED, { postId, stats });
        CacheService.invalidatePostCache(postId).catch(() => {});
        CacheService.invalidateFeedPatterns(userId).catch(() => {});

        return { action, likeCount, isLiked: shouldLike };
    }

    /**
     * Toggles 'Bookmark' state.
     */
    async toggleBookmark(postId, userId) {
        if (isDevPostUuid(postId)) {
            return { action: 'bookmark', bookmarkCount: 0 };
        }

        const post = await PostRepository.findByUuid(postId);
        if (!post) throw new NotFoundError('Post');

        const hasBookmarked = await PostInteractionRepository.hasBookmarked(userId, postId);
        let action = 'bookmark';

        try {
            if (hasBookmarked) {
                await PostInteractionRepository.deleteBookmark(userId, postId);
                action = 'unbookmark';
            } else {
                await PostInteractionRepository.createBookmark(userId, postId);
                action = 'bookmark';
                eventEmitter.emit(EVENTS.POST.BOOKMARKED, { postId, userId });
            }
        } catch (error) {
            Logger.warn(`[PostService:ToggleBookmark] Race condition handled for user ${userId} on post ${postId}`);
            const currentStatus = await PostInteractionRepository.hasBookmarked(userId, postId);
            action = currentStatus ? 'bookmark' : 'unbookmark';
        }

        const updated = await PostRepository.findByUuid(postId);
        CacheService.invalidatePostCache(postId).catch(() => {});
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        return { action, bookmarkCount: updated?.stats?.bookmarkCount || 0 };
    }

    async setBookmark(postId, userId, shouldBookmark) {
        if (isDevPostUuid(postId)) {
            return { action: shouldBookmark ? 'bookmark' : 'unbookmark', bookmarkCount: 0, isBookmarked: shouldBookmark };
        }

        const post = await PostRepository.findByUuid(postId);
        if (!post) throw new NotFoundError('Post');

        if (shouldBookmark) {
            await PostInteractionRepository.createBookmark(userId, postId);
            eventEmitter.emit(EVENTS.POST.BOOKMARKED, { postId, userId });
        } else {
            await PostInteractionRepository.deleteBookmark(userId, postId);
        }

        const updated = await PostRepository.findByUuid(postId);
        const bookmarkCount = updated?.stats?.bookmarkCount || 0;

        CacheService.invalidatePostCache(postId).catch(() => {});
        CacheService.invalidateFeedPatterns(userId).catch(() => {});

        return {
            action: shouldBookmark ? 'bookmark' : 'unbookmark',
            bookmarkCount,
            isBookmarked: shouldBookmark
        };
    }

    /**
     * Toggles 'Repost' state.
     */
    async toggleRepost(postId, userId) {
        if (isDevPostUuid(postId)) {
            return { action: 'repost', repostCount: 0 };
        }

        await this._runInteractionSafeguards(userId);
        
        const post = await PostRepository.findByUuid(postId);
        if (!post) throw new NotFoundError('Post');

        const hasReposted = await PostInteractionRepository.hasReposted(userId, postId);
        let action = 'repost';

        try {
            if (hasReposted) {
                await PostInteractionRepository.deleteRepost(userId, postId);
                action = 'unrepost';
            } else {
                await PostInteractionRepository.createRepost(userId, postId);
                action = 'repost';
            }
        } catch (error) {
            Logger.warn(`[PostService:ToggleRepost] Race condition handled for user ${userId} on post ${postId}`);
            const currentStatus = await PostInteractionRepository.hasReposted(userId, postId);
            action = currentStatus ? 'repost' : 'unrepost';
        }

        const updated = await PostRepository.findByUuid(postId);
        const stats = { 
            action, userId, 
            repostCount: updated.stats.repostCount,
            authorId: post.userId 
        };

        eventEmitter.emit(EVENTS.POST.REPOSTED, { postId, stats });

        // Invalidate both local and global caches for reposts
        CacheService.invalidatePostCache(postId).catch(() => {});
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        CacheService.invalidateDiscoveryCache().catch(() => {});

        return { action, repostCount: stats.repostCount };
    }

    async setRepost(postId, userId, shouldRepost) {
        if (isDevPostUuid(postId)) {
            return { action: shouldRepost ? 'repost' : 'unrepost', repostCount: 0, isReposted: shouldRepost };
        }

        await this._runInteractionSafeguards(userId);

        const post = await PostRepository.findByUuid(postId);
        if (!post) throw new NotFoundError('Post');

        if (shouldRepost) {
            await PostInteractionRepository.createRepost(userId, postId);
        } else {
            await PostInteractionRepository.deleteRepost(userId, postId);
        }

        const updated = await PostRepository.findByUuid(postId);
        const repostCount = updated?.stats?.repostCount || 0;
        const action = shouldRepost ? 'repost' : 'unrepost';

        eventEmitter.emit(EVENTS.POST.REPOSTED, { postId, stats: { action, userId, repostCount, authorId: post.userId } });
        CacheService.invalidatePostCache(postId).catch(() => {});
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        CacheService.invalidateDiscoveryCache().catch(() => {});

        return { action, repostCount, isReposted: shouldRepost };
    }

    // --- Private Infrastructure ---

    /**
     * Behavioral and identity safeguards for interactions.
     */
    async _runInteractionSafeguards(userId) {
        const frequency = await CacheService.trackInteractionFrequency(userId);
        if (frequency > 150) {
            throw new AppError('Hoạt động quá nhanh. Vui lòng chậm lại một chút.', 429);
        }

        const user = await IdentificationRepository.findByUuid(userId);
        if (!user) throw new NotFoundError('User');
    }

    async _runCreateSpamGuard(userId, data = {}) {
        const type = data.type || POST_TYPES.POST;
        const content = String(data.content || '');
        const normalizedContent = this._normalizeContentForSpam(content);
        const signals = this._extractContentSignals(content);
        const isComment = type === POST_TYPES.COMMENT || !!data.parentId;
        const isQuote = type === POST_TYPES.QUOTE || !!data.originalPostId;
        const hasAttachment = Array.isArray(data.mediaData) && data.mediaData.length > 0;
        const hasPoll = !!data.poll;

        if (signals.repeatedRun) {
            throw new AppError('This looks repetitive. Please edit it before posting.', 400, 'SPAM_CONTENT_REPETITIVE');
        }

        if (signals.urls > 4 || signals.mentions > 12 || signals.hashtags > 15) {
            throw new AppError('Too many links, mentions, or hashtags in one post.', 400, 'SPAM_CONTENT_DENSE');
        }

        if (!normalizedContent && !hasAttachment && !hasPoll && !isQuote) {
            throw new AppError('Post content or media is required.', 400, 'SPAM_CONTENT_EMPTY');
        }

        const now = Date.now();
        const tenMinutesAgo = new Date(now - 10 * 60 * 1000);
        const recentPosts = await prisma.post.findMany({
            where: {
                userId,
                deletedAt: null,
                createdAt: { gte: tenMinutesAgo }
            },
            select: {
                uuid: true,
                type: true,
                content: true,
                createdAt: true
            },
            orderBy: { createdAt: 'desc' },
            take: 50
        });

        const lastPost = recentPosts[0];
        if (lastPost) {
            const elapsedMs = now - new Date(lastPost.createdAt).getTime();
            const minGapMs = isComment ? 3000 : isQuote ? 6000 : 8000;
            if (elapsedMs < minGapMs) {
                throw new AppError('You are posting too fast. Please wait a moment.', 429, 'SPAM_POSTING_TOO_FAST', {
                    retryAfterMs: minGapMs - elapsedMs
                });
            }
        }

        const recentSameLane = recentPosts.filter(post => {
            const postType = String(post.type);
            if (isComment) return postType === POST_TYPES.COMMENT;
            return postType !== POST_TYPES.COMMENT;
        });
        const burstLimit = isComment ? 20 : 8;
        if (recentSameLane.length >= burstLimit) {
            throw new AppError('You have posted a lot recently. Please slow down for a few minutes.', 429, 'SPAM_BURST_LIMIT');
        }

        if (normalizedContent.length >= 8) {
            const duplicated = recentPosts.some(post => {
                if (String(post.type) !== type) return false;
                return this._normalizeContentForSpam(post.content) === normalizedContent;
            });
            if (duplicated) {
                throw new AppError('This looks like a duplicate of something you just posted.', 409, 'SPAM_DUPLICATE_CONTENT');
            }
        }
    }

    _normalizeContentForSpam(content = '') {
        return String(content || '')
            .toLowerCase()
            .replace(/https?:\/\/\S+/g, '<url>')
            .replace(/www\.\S+/g, '<url>')
            .replace(/[^\p{L}\p{N}#@<>\s]/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    _extractContentSignals(content = '') {
        const text = String(content || '');
        return {
            urls: (text.match(/https?:\/\/\S+|www\.\S+/gi) || []).length,
            mentions: (text.match(/(^|[^\w])@([a-zA-Z0-9_]{2,50})(?:@[a-zA-Z0-9.-]+)?/g) || []).length,
            hashtags: (text.match(/(^|\s)#[\p{L}\p{N}_]{2,60}/gu) || []).length,
            repeatedRun: /(.)\1{18,}/u.test(text)
        };
    }

    async _resolveUserUuid(identifier) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
        if (isUuid) return identifier;

        const cleanId = identifier.startsWith('@') ? identifier.slice(1) : identifier;
        const user = await IdentificationService.checkExists(cleanId);
        return user?.uuid || null;
    }



    _resolveFinalType(data) {
        const { type = POST_TYPES.POST, threadIndex, threadTotal } = data;
        if (threadIndex === 1 && threadTotal > 1 && type === POST_TYPES.POST) return POST_TYPES.THREAD;
        return type;
    }

    _normalizeMedia(files, gifUrl) {
        const media = files.map(m => {
            const url = MediaService.resolveFileUrl(m);
            if (!url) return null;

            return {
                type: m.mimetype?.startsWith('video') ? MEDIA_TYPES.VIDEO :
                      m.mimetype?.startsWith('image/gif') ? MEDIA_TYPES.GIF : MEDIA_TYPES.IMAGE,
                url, mimeType: m.mimetype, size: m.size || 0, width: m.width, height: m.height
            };
        }).filter(Boolean);

        if (gifUrl) media.push({ type: MEDIA_TYPES.GIF, url: gifUrl, mimeType: 'image/gif' });
        return media;
    }

    async _processPostLifecycle(userId, post, content) {
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        if (post.visibility === 'PUBLIC') CacheService.invalidateDiscoveryCache().catch(() => {});
        
        const hashtags = HashtagService.extractHashtags(content);
        if (hashtags.length > 0) await HashtagService.processHashtags(post.uuid, hashtags).catch(() => {});

        // Phát sự kiện chuyên biệt cho Bình luận hoặc Bài viết mới
        if (post.parentId || post.type === 'COMMENT') {
            eventEmitter.emit(EVENTS.POST.COMMENTED, { userId, postId: post.parentId, comment: post });
        } else {
            eventEmitter.emit(EVENTS.POST.CREATED, { post });
        }

        this._processMentions(post.uuid, userId, content).catch(e => Logger.warn('[PostService:Mentions] Error:', e.message));
    }

    async _processMentions(postId, authorId, content = '') {
        const usernames = Array.from(new Set(
            String(content || '')
                .match(/(^|[^\w])@([a-zA-Z0-9_]{2,50})(?:@[a-zA-Z0-9.-]+)?/g)
                ?.map(match => match.replace(/^[^@]*@/, '').split('@')[0].toLowerCase())
                .filter(Boolean) || []
        ));
        if (!usernames.length) return;

        const mentionedUsers = await IdentificationRepository.model.findMany({
            where: {
                username: { in: usernames, mode: 'insensitive' },
                deletedAt: null,
                status: 'ACTIVE'
            },
            select: { uuid: true, username: true }
        });
        if (!mentionedUsers.length) return;

        await Promise.all(mentionedUsers.map(user =>
            IdentificationRepository.prisma.postMention.create({
                data: { postId, userId: user.uuid }
            }).catch(() => null)
        ));

        mentionedUsers
            .filter(user => user.uuid !== authorId)
            .forEach(user => eventEmitter.emit('user_mentioned', { postId, authorId, mentionedUserId: user.uuid, username: user.username }));
    }

    async _attachFeedExplanation(post, currentUserId, activeAlgo = null) {
        if (!currentUserId || !post) return post;
        try {
            const rankedPosts = await AlgorithmService.sortPostsByAlgorithm([post], currentUserId, { algorithm: activeAlgo });
            const explained = rankedPosts.find(item => item.uuid === post.uuid);
            if (explained?._whiteBoxExplanation) return explained;

            if (!activeAlgo) return post;
            return {
                ...post,
                _whiteBoxExplanation: {
                    totalScore: '0.0000',
                    steps: [],
                    path: [{
                        step: 'Active feed filter',
                        reasoning: 'This post was opened directly and did not pass one or more active feed filters.',
                        timestamp: new Date()
                    }],
                    algorithm: {
                        uuid: activeAlgo.uuid,
                        name: activeAlgo.name,
                        version: activeAlgo.version,
                        installedFromId: activeAlgo.installedFromId
                    },
                    pluginDependencies: Array.isArray(activeAlgo.pluginDependencies) ? activeAlgo.pluginDependencies : []
                }
            };
        } catch (error) {
            Logger.warn(`[PostService:FeedExplanation] Unable to explain post ${post.uuid}: ${error.message}`);
            return post;
        }
    }

    async _getOrComputeSWR(key, computeFn, ttl = 300) {
        const cached = await CacheService.get(key);
        if (cached) {
            const age = Date.now() - (cached._swr_timestamp || 0);
            if (age > (ttl * 0.8) * 1000) {
                computeFn().then(d => CacheService.set(key, { ...d, _swr_timestamp: Date.now() }, ttl * 2)).catch(() => {});
            }
            return cached;
        }
        const data = await computeFn();
        const swrData = { ...data, _swr_timestamp: Date.now() };
        await CacheService.set(key, swrData, ttl * 2);
        return swrData;
    }
}

module.exports = new PostService();
