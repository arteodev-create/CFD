const { POST_STATUS, POST_TYPES } = require('../../../core/Constants');
const { POST_STANDARD_INCLUDE, POST_FEED_INCLUDE } = require('./Post.Inclusions');
const prisma = require('../../../config/Prisma.Client');
const { Prisma } = require('@prisma/client');

/**
 * PostQueryRepository (ABS v14.1 Platinum)
 * Re-engineered for high-granularity query orchestration and strict 40-line compliance.
 */
class PostQueryRepository {
    constructor(model) {
        this.model = model;
        this.prisma = prisma;
        this._moderationReady = false;
    }

    async _ensureModerationTables() {
        if (this._moderationReady) return;
        await this.prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
        await this.prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS user_blocks (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                target_user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, target_user_id)
            )
        `);
        await this.prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS user_mutes (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                target_user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, target_user_id)
            )
        `);
        await this.prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS post_feedback (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                post_id UUID NOT NULL REFERENCES posts(uuid) ON DELETE CASCADE,
                author_id UUID REFERENCES users(uuid) ON DELETE SET NULL,
                topic TEXT,
                hashtags TEXT[] DEFAULT ARRAY[]::TEXT[],
                action TEXT NOT NULL,
                reason TEXT,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, post_id)
            )
        `);
        await this.prisma.$executeRawUnsafe(`ALTER TABLE post_feedback ADD COLUMN IF NOT EXISTS hashtags TEXT[] DEFAULT ARRAY[]::TEXT[]`);
        this._moderationReady = true;
    }

    async _hiddenUserIds(userId) {
        if (!userId) return [];
        await this._ensureModerationTables();
        const rows = await this.prisma.$queryRaw`
            SELECT target_user_id::text AS id FROM user_blocks WHERE user_id = ${userId}::uuid
            UNION
            SELECT user_id::text AS id FROM user_blocks WHERE target_user_id = ${userId}::uuid
            UNION
            SELECT target_user_id::text AS id FROM user_mutes WHERE user_id = ${userId}::uuid
        `;
        return rows.map(row => row.id).filter(Boolean);
    }

    async _hiddenPostIds(userId) {
        if (!userId) return [];
        await this._ensureModerationTables();
        const rows = await this.prisma.$queryRaw`
            SELECT post_id::text AS id
            FROM post_feedback
            WHERE user_id = ${userId}::uuid
              AND action IN ('hide', 'not_interested', 'report')
        `;
        return rows.map(row => row.id).filter(Boolean);
    }

    /**
     * Retrieval engine for a single detailed post.
     */
    async findDetailed(uuid, currentUserId = null) {
        const post = await this.model.findFirst({
            where: { uuid, deletedAt: null },
            include: POST_STANDARD_INCLUDE
        });
        if (!post || !currentUserId) return post;

        const [like, bookmark, repost, reaction] = await Promise.all([
            this.prisma.like.findUnique({ where: { userId_postId: { userId: currentUserId, postId: post.uuid } } }),
            this.prisma.bookmark.findUnique({ where: { userId_postId: { userId: currentUserId, postId: post.uuid } } }),
            this.prisma.repost.findUnique({ where: { userId_postId: { userId: currentUserId, postId: post.uuid } } }),
            this.prisma.reaction.findFirst({ 
                where: { userId: currentUserId, postId: post.uuid },
                orderBy: { createdAt: 'desc' }
            })
        ]);

        return { 
            ...post, 
            isLiked: !!like, 
            isBookmarked: !!bookmark, 
            isReposted: !!repost,
            myReaction: reaction?.emoji || null
        };
    }

    async findDetailedFast(uuid, currentUserId = null) {
        if (!uuid) return null;
        const rows = await this._queryRawPostRows({
            userId: currentUserId,
            filters: [Prisma.sql`p.uuid = ${uuid}::uuid`],
            orderBy: Prisma.sql`p.created_at DESC`,
            limit: 1,
            skip: 0
        });
        return rows[0] || null;
    }

    /**
     * Main algorithm-driven feed retrieval.
     */
    async findFeed({ userId, page = 1, limit = 20, location, topic, sort, includeGlobal = false, skip: manualSkip }) {
        const skip = manualSkip !== undefined ? manualSkip : (page - 1) * limit;
        if (includeGlobal) {
            return await this._findGlobalFeedRaw({ userId, limit, skip, location, topic, sort });
        }

        const { where, followedUuids } = await this._buildFeedWhere(userId, location, topic, includeGlobal);
        const orderBy = this._resolveFeedOrderBy(sort);

        const [posts, totalPosts] = await Promise.all([
            this.model.findMany({ where, include: POST_FEED_INCLUDE, orderBy, take: limit, skip }),
            this.model.count({ where })
        ]);
        
        const { repostedPosts, totalReposts } = await this._fetchFeedReposts(userId, followedUuids, includeGlobal, limit, skip);
        const mergedResults = this._mergeAndSortFeed(posts, repostedPosts, limit);
        const enrichedPosts = await this._enrichInteractions(mergedResults, userId);
        return { posts: enrichedPosts, total: totalPosts + totalReposts };
    }

    async _findGlobalFeedRaw({ userId, limit, skip, location, topic, sort }) {
        const hiddenUserIds = await this._hiddenUserIds(userId);
        const filters = [
            Prisma.sql`p.deleted_at IS NULL`,
            Prisma.sql`p.status::text = 'PUBLISHED'`,
            Prisma.sql`p.type::text IN ('POST', 'QUOTE', 'THREAD')`
        ];
        if (hiddenUserIds.length > 0) filters.push(Prisma.sql`p.user_id::text NOT IN (${Prisma.join(hiddenUserIds)})`);
        if (userId) {
            filters.push(Prisma.sql`NOT EXISTS (
                SELECT 1 FROM post_feedback pf
                WHERE pf.user_id = ${userId}::uuid
                  AND pf.post_id = p.uuid
                  AND pf.action IN ('hide', 'not_interested', 'report')
            )`);
        }

        if (topic) filters.push(Prisma.sql`p.topic = ${topic}`);
        if (location) filters.push(Prisma.sql`LOWER(p.location) LIKE ${`%${String(location).toLowerCase()}%`}`);

        const orderBy = sort === 'popular'
            ? Prisma.sql`COALESCE(ps.like_count, 0) DESC, COALESCE(ps.repost_count, 0) DESC, p.created_at DESC`
            : sort === 'trending'
                ? Prisma.sql`p.trending_score DESC, p.created_at DESC`
                : Prisma.sql`p.created_at DESC`;

        const rows = await this._queryRawPostRows({ userId, filters, orderBy, limit, skip });

        return { posts: rows, total: Number(rows[0]?._fullCount || 0) };
    }

    async _queryRawPostRows({ userId, filters, orderBy, limit, skip }) {
        const rows = await this.prisma.$queryRaw`
            SELECT
                p.uuid::text AS uuid,
                p.user_id::text AS user_id,
                p.type::text AS type,
                p.content AS content,
                p.parent_id::text AS parent_id,
                p.original_post_id::text AS original_post_id,
                p.visibility::text AS visibility,
                p.status::text AS status,
                p.topic AS topic,
                p.location AS location,
                p.is_edited AS is_edited,
                p.edited_at AS edited_at,
                p.is_ephemeral AS is_ephemeral,
                p.expires_at AS expires_at,
                p.trending_score AS trending_score,
                p.created_at AS created_at,
                p.updated_at AS updated_at,
                p.thread_index AS thread_index,
                p.thread_total AS thread_total,
                COUNT(*) OVER()::int AS full_count,
                json_build_object(
                    'uuid', u.uuid::text,
                    'username', u.username,
                    'identityDomain', u.identity_domain,
                    'fullName', u.full_name,
                    'avatar', u.avatar,
                    'isVerified', u.is_verified
                ) AS user,
                json_build_object(
                    'postId', p.uuid::text,
                    'likeCount', COALESCE(ps.like_count, 0),
                    'repostCount', COALESCE(ps.repost_count, 0),
                    'quoteCount', COALESCE(ps.quote_count, 0),
                    'replyCount', COALESCE(ps.reply_count, 0),
                    'bookmarkCount', COALESCE(ps.bookmark_count, 0),
                    'viewCount', COALESCE(ps.view_count, 0)
                ) AS stats,
                COALESCE(media_rows.media, '[]'::json) AS media,
                EXISTS(SELECT 1 FROM likes l WHERE l.user_id = ${userId}::uuid AND l.post_id = p.uuid) AS is_liked,
                EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id = ${userId}::uuid AND b.post_id = p.uuid) AS is_bookmarked,
                EXISTS(SELECT 1 FROM reposts r WHERE r.user_id = ${userId}::uuid AND r.post_id = p.uuid) AS is_reposted,
                EXISTS(SELECT 1 FROM posts c WHERE c.user_id = ${userId}::uuid AND c.parent_id = p.uuid AND c.type::text = 'COMMENT' AND c.deleted_at IS NULL) AS has_commented,
                EXISTS(SELECT 1 FROM posts q WHERE q.user_id = ${userId}::uuid AND q.original_post_id = p.uuid AND q.type::text = 'QUOTE' AND q.deleted_at IS NULL) AS has_quoted,
                (
                    SELECT rr.emoji
                    FROM reactions rr
                    WHERE rr.user_id = ${userId}::uuid AND rr.post_id = p.uuid
                    ORDER BY rr.created_at DESC
                    LIMIT 1
                ) AS my_reaction
            FROM posts p
            JOIN users u ON u.uuid = p.user_id
            LEFT JOIN post_stats ps ON ps.post_id = p.uuid
            LEFT JOIN LATERAL (
                SELECT json_agg(json_build_object(
                    'uuid', pm.uuid::text,
                    'postId', pm.post_id::text,
                    'type', pm.type::text,
                    'url', pm.url,
                    'thumbnailUrl', pm.thumbnail_url,
                    'blurHash', pm.blur_hash,
                    'mimeType', pm.mime_type,
                    'size', pm.size,
                    'width', pm.width,
                    'height', pm.height,
                    'duration', pm.duration,
                    'displayOrder', pm.display_order,
                    'createdAt', pm.created_at
                ) ORDER BY pm.display_order ASC) AS media
                FROM post_media pm
                WHERE pm.post_id = p.uuid
            ) media_rows ON true
            WHERE ${Prisma.join(filters, ' AND ')}
            ORDER BY ${orderBy}
            LIMIT ${limit}
            OFFSET ${skip}
        `;

        return rows.map(row => ({
            uuid: row.uuid,
            userId: row.user_id,
            type: row.type,
            content: row.content,
            parentId: row.parent_id,
            originalPostId: row.original_post_id,
            visibility: row.visibility,
            status: row.status,
            topic: row.topic,
            location: row.location,
            isEdited: row.is_edited,
            editedAt: row.edited_at,
            isEphemeral: row.is_ephemeral,
            expiresAt: row.expires_at,
            trendingScore: Number(row.trending_score || 0),
            createdAt: row.created_at,
            updatedAt: row.updated_at,
            threadIndex: row.thread_index,
            threadTotal: row.thread_total,
            user: row.user,
            stats: row.stats,
            media: Array.isArray(row.media) ? row.media : [],
            reactions: [],
            poll: null,
            isLiked: Boolean(row.is_liked),
            isBookmarked: Boolean(row.is_bookmarked),
            isReposted: Boolean(row.is_reposted),
            hasCommented: Boolean(row.has_commented),
            hasQuoted: Boolean(row.has_quoted),
            myReaction: row.my_reaction || null,
            _fullCount: Number(row.full_count || 0)
        }));
    }

    /**
     * Retrieval engine for a specific user's posts (Tab-based).
     */
    async findByUserId({ userId, currentUserId = null, page = 1, limit = 20, tab = 'posts' }) {
        if (!userId) return { posts: [], total: 0 };
        const hiddenUserIds = await this._hiddenUserIds(currentUserId);
        if (hiddenUserIds.includes(userId)) return { posts: [], total: 0 };
        const skip = (page - 1) * limit;

        const { posts, total } = await this._dispatchUserQuery(userId, tab, limit, skip);
        const enrichedPosts = await this._enrichInteractions(posts, currentUserId);

        return { posts: enrichedPosts, total };
    }

    /**
     * Retrieval engine for comments/replies.
     */
    async findReplies(postId, currentUserId = null, limit = 20, skip = 0) {
        const hiddenUserIds = await this._hiddenUserIds(currentUserId);
        const where = { parentId: postId, deletedAt: null };
        if (hiddenUserIds.length > 0) where.userId = { notIn: hiddenUserIds };
        const [comments, total] = await Promise.all([
            this.model.findMany({
                where,
                include: POST_STANDARD_INCLUDE,
                orderBy: { createdAt: 'asc' },
                take: limit,
                skip
            }),
            this.model.count({ where })
        ]);
        const enrichedComments = await this._enrichInteractions(comments, currentUserId);
        return { comments: enrichedComments, total };
    }

    /**
     * Search engine for posts/hashtags.
     */
    async searchPosts(query, options = {}) {
        const { limit = 20, sort = 'newest', hasMedia = false } = options;
        let where = this._buildSearchWhere(query, options.type, hasMedia);
        const hiddenUserIds = await this._hiddenUserIds(options.currentUserId);
        const hiddenPostIds = await this._hiddenPostIds(options.currentUserId);
        if (hiddenUserIds.length > 0) where.userId = { notIn: hiddenUserIds };
        if (hiddenPostIds.length > 0) where.uuid = { notIn: hiddenPostIds };
        const orderBy = sort === 'popular' 
            ? [{ stats: { likeCount: 'desc' } }, { stats: { repostCount: 'desc' } }, { createdAt: 'desc' }]
            : { createdAt: 'desc' };

        let results = await this.model.findMany({ where, include: POST_STANDARD_INCLUDE, orderBy, take: limit });
        if (results.length === 0 && query.includes(' ') && options.type !== 'tag') {
            const keywords = query.split(/\s+/).filter(k => k.length > 1);
            where = this._buildSearchWhere(keywords, options.type, hasMedia);
            if (hiddenUserIds.length > 0) where.userId = { notIn: hiddenUserIds };
            if (hiddenPostIds.length > 0) where.uuid = { notIn: hiddenPostIds };
            results = await this.model.findMany({ where, include: POST_STANDARD_INCLUDE, orderBy, take: limit });
        }
        return await this._enrichInteractions(results, options.currentUserId);
    }

    // --- Identification Helpers (New) ---

    async findByPartialUuid(idOrUuid, options = {}) {
        if (!idOrUuid) return null;
        const pattern = options.mode === 'suffix' ? `%${idOrUuid}` : `${idOrUuid}%`;
        const limit = options.preferTopLevel ? 1 : 2;
        const matches = await this.prisma.$queryRaw`
            SELECT uuid::text AS uuid
            FROM posts
            WHERE replace(uuid::text, '-', '') LIKE ${pattern}
              AND deleted_at IS NULL
            ORDER BY
              CASE WHEN parent_id IS NULL THEN 0 ELSE 1 END,
              created_at DESC
            LIMIT ${limit}
        `;
        if (options.preferTopLevel) return matches[0]?.uuid || null;
        return matches.length === 1 ? matches[0].uuid : null;
    }

    async existsByTopicOrHashtag(query) {
        const count = await this.model.count({
            where: { 
                deletedAt: null, 
                OR: [
                    { topic: { contains: query, mode: 'insensitive' } }, 
                    { content: { contains: query, mode: 'insensitive' } }
                ] 
            }
        });
        return count > 0;
    }

    async findDiscovery(conditions, limit = 10) {
        const where = { 
            deletedAt: null, 
            parentId: null, 
            status: 'PUBLISHED'
        };
        
        if (conditions && Array.isArray(conditions) && conditions.length > 0) {
            where.OR = conditions;
        }

        return await this.model.findMany({ 
            where, 
            include: POST_STANDARD_INCLUDE, 
            orderBy: { createdAt: 'desc' }, 
            take: limit 
        });
    }

    /**
     * Retrieval engine for high-engagement "Hot" posts.
     */
    async findHot(limit = 10) {
        return await this.model.findMany({
            where: { 
                deletedAt: null, 
                status: POST_STATUS.PUBLISHED,
                type: { in: [POST_TYPES.POST, POST_TYPES.QUOTE, POST_TYPES.THREAD] }
            },
            include: POST_STANDARD_INCLUDE,
            orderBy: [
                { trendingScore: 'desc' },
                { stats: { likeCount: 'desc' } },
                { createdAt: 'desc' }
            ],
            take: limit
        });
    }

    /**
     * Specialized engine for trend-specific discovery.
     */
    async findTrendingDetail(query, limit = 20) {
        const cleanQuery = query.replace('#', '').trim();
        return await this.model.findMany({
            where: {
                deletedAt: null,
                status: POST_STATUS.PUBLISHED,
                parentId: null, // Only top-level posts
                OR: [
                    { topic: { contains: cleanQuery, mode: 'insensitive' } },
                    { content: { contains: cleanQuery, mode: 'insensitive' } },
                    { hashtags: { some: { hashtag: { name: { contains: cleanQuery.toLowerCase(), mode: 'insensitive' } } } } }
                ]
            },
            include: POST_STANDARD_INCLUDE,
            orderBy: [
                { trendingScore: 'desc' },
                { createdAt: 'desc' }
            ],
            take: limit
        });
    }

    // --- Private Infrastructure (Granular Methods ≤ 40 lines) ---

    async _buildFeedWhere(userId, location, topic, includeGlobal) {
        let where = { deletedAt: null, status: POST_STATUS.PUBLISHED, type: { in: [POST_TYPES.POST, POST_TYPES.QUOTE, POST_TYPES.THREAD] } };
        let followedUuids = [];
        const hiddenUserIds = await this._hiddenUserIds(userId);

        if (topic) {
            where.topic = topic;
        }

        if (location) {
            where.location = { contains: location, mode: 'insensitive' };
        } else if (userId && !includeGlobal) {
            const followed = await this.prisma.follow.findMany({ where: { followerId: userId }, select: { followingId: true } });
            followedUuids = followed.map(f => f.followingId).concat(userId);
            where.userId = { in: followedUuids };
        }
        if (hiddenUserIds.length > 0) {
            followedUuids = followedUuids.filter(id => !hiddenUserIds.includes(id));
            where.userId = where.userId?.in
                ? { in: where.userId.in.filter(id => !hiddenUserIds.includes(id)), notIn: hiddenUserIds }
                : { notIn: hiddenUserIds };
        }
        if (userId) {
            const hiddenPostIds = await this._hiddenPostIds(userId);
            if (hiddenPostIds.length > 0) where.uuid = { notIn: hiddenPostIds };
        }
        return { where, followedUuids };
    }

    _resolveFeedOrderBy(sort) {
        if (sort === 'popular') return [{ stats: { likeCount: 'desc' } }, { stats: { repostCount: 'desc' } }, { createdAt: 'desc' }];
        if (sort === 'trending') return { trendingScore: 'desc' };
        return { createdAt: 'desc' };
    }

    async _fetchFeedReposts(userId, followedUuids, includeGlobal, limit, skip = 0) {
        let repostWhere = null;
        const hiddenUserIds = await this._hiddenUserIds(userId);

        if (userId && !includeGlobal) {
            const targets = followedUuids.filter(id => id !== userId && !hiddenUserIds.includes(id));
            if (targets.length > 0) repostWhere = { userId: { in: targets } };
        }

        if (!repostWhere) return { repostedPosts: [], totalReposts: 0 };

        const [repostRecords, totalReposts] = await Promise.all([
            this.prisma.repost.findMany({
                where: {
                    ...repostWhere,
                    post: hiddenUserIds.length > 0 ? { userId: { notIn: hiddenUserIds } } : undefined
                },
                include: { post: { include: POST_FEED_INCLUDE }, user: { select: { uuid: true, username: true, identityDomain: true, fullName: true, avatar: true } } },
                orderBy: { createdAt: 'desc' },
                take: limit,
                skip
            }),
            this.prisma.repost.count({
                where: {
                    ...repostWhere,
                    post: hiddenUserIds.length > 0 ? { userId: { notIn: hiddenUserIds } } : undefined
                }
            })
        ]);

        return { 
            repostedPosts: repostRecords.map(r => ({ ...r.post, repostUser: r.user, isRepostedDisplay: true, createdAt: r.createdAt })), 
            totalReposts 
        };
    }

    _mergeAndSortFeed(posts, repostedPosts, limit) {
        if (!repostedPosts.length) return posts;
        const resultsMap = new Map();
        posts.forEach(p => resultsMap.set(p.uuid, p));
        repostedPosts.forEach(rp => resultsMap.set(rp.uuid, rp));
        
        return Array.from(resultsMap.values())
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
            .slice(0, limit);
    }

    async _dispatchUserQuery(userId, tab, limit, skip) {
        const queryMap = {
            replies: () => this._queryUserReplies(userId, limit, skip),
            media: () => this._queryUserMedia(userId, limit, skip),
            reposts: () => this._queryUserReposts(userId, limit, skip),
            likes: () => this._queryUserLikes(userId, limit, skip),
            posts: () => this._queryUserBasePosts(userId, limit, skip)
        };
        return await (queryMap[tab] || queryMap.posts)();
    }

    async _queryUserBasePosts(userId, limit, skip) {
        const where = { 
            userId, 
            deletedAt: null, 
            status: POST_STATUS.PUBLISHED,
            type: { in: [POST_TYPES.POST, POST_TYPES.THREAD] } 
        };
        const [posts, total] = await Promise.all([
            this.model.findMany({ where, include: POST_STANDARD_INCLUDE, orderBy: { createdAt: 'desc' }, take: limit, skip }),
            this.model.count({ where })
        ]);

        return { posts, total };
    }

    async _queryUserReplies(userId, limit, skip) {
        const where = { userId, deletedAt: null, status: POST_STATUS.PUBLISHED, type: POST_TYPES.COMMENT };
        const [posts, total] = await Promise.all([
            this.model.findMany({ where, include: POST_STANDARD_INCLUDE, orderBy: { createdAt: 'desc' }, take: limit, skip }),
            this.model.count({ where })
        ]);
        return { posts, total };
    }

    async _queryUserMedia(userId, limit, skip) {
        const where = { userId, deletedAt: null, status: POST_STATUS.PUBLISHED, media: { some: {} }, type: { in: [POST_TYPES.POST, POST_TYPES.QUOTE] } };
        const [posts, total] = await Promise.all([
            this.model.findMany({ where, include: POST_STANDARD_INCLUDE, orderBy: { createdAt: 'desc' }, take: limit, skip }),
            this.model.count({ where })
        ]);
        return { posts, total };
    }

    async _queryUserLikes(userId, limit, skip) {
        const where = { likes: { some: { userId } }, deletedAt: null, status: POST_STATUS.PUBLISHED };
        const [posts, total] = await Promise.all([
            this.model.findMany({ where, include: POST_STANDARD_INCLUDE, orderBy: { createdAt: 'desc' }, take: limit, skip }),
            this.model.count({ where })
        ]);
        return { posts, total };
    }

    async _queryUserReposts(userId, limit, skip) {
        const [reposts, quotes, rCount, qCount] = await Promise.all([
            this.prisma.repost.findMany({
                where: { userId },
                include: { 
                    post: { include: POST_STANDARD_INCLUDE },
                    user: { select: { uuid: true, username: true, identityDomain: true, fullName: true, avatar: true } }
                },
                orderBy: { createdAt: 'desc' },
                take: limit,
                skip
            }),
            this.model.findMany({
                where: { userId, type: POST_TYPES.QUOTE, deletedAt: null, status: POST_STATUS.PUBLISHED },
                include: POST_STANDARD_INCLUDE,
                orderBy: { createdAt: 'desc' },
                take: limit,
                skip
            }),
            this.prisma.repost.count({ where: { userId } }),
            this.model.count({ where: { userId, type: POST_TYPES.QUOTE, deletedAt: null, status: POST_STATUS.PUBLISHED } })
        ]);
        
        const formattedReposts = reposts.map(r => ({
            ...r.post,
            isRepostedDisplay: true,
            repostUser: r.user,
            repostCreatedAt: r.createdAt
        }));
        
        const merged = [...formattedReposts, ...quotes]
            .sort((a, b) => new Date(b.repostCreatedAt || b.createdAt) - new Date(a.repostCreatedAt || a.createdAt))
            .slice(0, limit);
            
        return { posts: merged, total: rCount + qCount };
    }

    async _enrichInteractions(posts, currentUserId) {
        if (!currentUserId || !posts.length) return posts;
        const postUuids = posts.map(p => p.uuid);

        const pollIds = posts.map(p => p.poll?.uuid).filter(Boolean);
        const [likes, bookmarks, reposts, reactions, commentedPosts, quotedPosts, pollVotes] = await Promise.all([
            this.prisma.like.findMany({ where: { userId: currentUserId, postId: { in: postUuids } }, select: { postId: true } }),
            this.prisma.bookmark.findMany({ where: { userId: currentUserId, postId: { in: postUuids } }, select: { postId: true } }),
            this.prisma.repost.findMany({ where: { userId: currentUserId, postId: { in: postUuids } }, select: { postId: true } }),
            this.prisma.reaction.findMany({
                where: { userId: currentUserId, postId: { in: postUuids } },
                select: { postId: true, emoji: true },
                orderBy: { createdAt: 'desc' }
            }),
            this.prisma.post.findMany({
                where: { userId: currentUserId, parentId: { in: postUuids }, type: 'COMMENT', deletedAt: null },
                select: { parentId: true }
            }),
            this.prisma.post.findMany({
                where: { userId: currentUserId, originalPostId: { in: postUuids }, type: 'QUOTE', deletedAt: null },
                select: { originalPostId: true }
            }),
            pollIds.length
                ? this.prisma.pollVote.findMany({
                    where: { userId: currentUserId, pollId: { in: pollIds } },
                    select: { pollId: true, optionUuid: true }
                })
                : []
        ]);

        const likeSet = new Set(likes.map(row => row.postId));
        const bookmarkSet = new Set(bookmarks.map(row => row.postId));
        const repostSet = new Set(reposts.map(row => row.postId));
        const commentedSet = new Set(commentedPosts.map(row => row.parentId).filter(Boolean));
        const quotedSet = new Set(quotedPosts.map(row => row.originalPostId).filter(Boolean));
        const reactionMap = new Map();
        reactions.forEach(row => {
            if (!reactionMap.has(row.postId)) reactionMap.set(row.postId, row.emoji);
        });
        const pollVoteMap = new Map(pollVotes.map(row => [row.pollId, row.optionUuid]));

        return posts.map(p => {
            return {
                ...p,
                isLiked: likeSet.has(p.uuid),
                isBookmarked: bookmarkSet.has(p.uuid),
                isReposted: repostSet.has(p.uuid),
                hasCommented: commentedSet.has(p.uuid),
                hasQuoted: quotedSet.has(p.uuid),
                myReaction: reactionMap.get(p.uuid) || null,
                poll: p.poll ? {
                    ...p.poll,
                    userVoteOptionId: pollVoteMap.get(p.poll.uuid) || null
                } : p.poll
            };
        });
    }

    _buildSearchWhere(query, type, hasMedia) {
        const cleanQuery = Array.isArray(query) ? query : query.replace('#', '').trim();
        const terms = Array.isArray(cleanQuery) ? cleanQuery : [cleanQuery];
        
        let where = { 
            OR: terms.flatMap(t => [
                { content: { contains: t, mode: 'insensitive' } },
                { topic: { contains: t, mode: 'insensitive' } },
                { hashtags: { some: { hashtag: { name: { contains: t.toLowerCase(), mode: 'insensitive' } } } } }
            ]), 
            deletedAt: null, 
            status: POST_STATUS.PUBLISHED 
        };

        if (type === 'tag') {
            where = { hashtags: { some: { hashtag: { name: { equals: terms[0].toLowerCase(), mode: 'insensitive' } } } }, deletedAt: null, status: POST_STATUS.PUBLISHED };
        }
        if (hasMedia) where.media = { some: {} };
        return where;
    }
}

module.exports = PostQueryRepository;
