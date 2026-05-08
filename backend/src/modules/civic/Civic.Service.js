const Repository = require('./Civic.Repository');
const { AppError } = require('../../core/Errors');
const { eventEmitter, EVENTS } = require('../../events');
const CacheService = require('../../infra/cache/Cache.Service');
const prisma = require('../../config/Prisma.Client');

/**
 * [AIS] CivicService
 * Trách nhiệm: Xử lý logic nghiệp vụ cho các tương tác dân sự trong Arteo.
 * Chuẩn ABS v14.1 Platinum.
 */
class CivicService {
    constructor() {
        this._moderationReady = false;
    }
    
    /**
     * Chuyển đổi trạng thái theo dõi công dân.
     */
    async toggleFollow(followerId, followingId) {
        if (followerId === followingId) {
            throw new AppError('Không thể tự theo dõi chính mình.', 400);
        }

        // Kiểm tra an toàn hạ tầng (tần suất thao tác)
        await this._runInteractionSafeguards(followerId);

        const isFollowing = await Repository.findFollow(followerId, followingId);
        
        if (isFollowing) {
            return await this._unfollow(followerId, followingId);
        } else {
            return await this._follow(followerId, followingId);
        }
    }

    /**
     * Logic: Theo dõi công dân.
     */
    async _follow(followerId, followingId) {
        await Repository.createFollow(followerId, followingId);
        
        // Phát sự kiện để các module khác (như Notification) có thể bắt được
        eventEmitter.emit(EVENTS.USER.FOLLOWED, { followerId, followingId });
        
        return { action: 'follow', status: 'success' };
    }

    /**
     * Logic: Bỏ theo dõi công dân.
     */
    async _unfollow(followerId, followingId) {
        await Repository.deleteFollow(followerId, followingId);
        
        eventEmitter.emit(EVENTS.USER.UNFOLLOWED, { followerId, followingId });
        
        return { action: 'unfollow', status: 'success' };
    }

    /**
     * Chuyển đổi trạng thái cảm xúc dân sự cho bài viết.
     */
    async toggleReaction(userId, postId, emoji) {
        // [ABS-14.1] Đánh thức Bang: Cập nhật logic Time Oxygen Platinum.
        await this._runInteractionSafeguards(userId);
        
        return await prisma.$transaction(async (tx) => {
            // 1. Tìm reaction hiện tại của người dùng trên bài viết này
            const existing = await tx.reaction.findFirst({
                where: { userId, postId },
                orderBy: { createdAt: 'desc' }
            });

            // 2. Xử lý logic Toggle
            if (existing) {
                // Nếu là cùng một loại emoji -> Xóa bỏ hoàn toàn các reaction của user này trên post này
                if (existing.emoji === emoji) {
                    await tx.reaction.deleteMany({ where: { userId, postId } });
                    return { action: 'remove_reaction', status: 'success' };
                } 
                
                // Nếu là emoji khác -> Xóa hết cái cũ để chuẩn bị thêm cái mới
                await tx.reaction.deleteMany({ where: { userId, postId } });
            }

            // 3. Thêm bản ghi cảm xúc mới
            const newReaction = await tx.reaction.create({
                data: { userId, postId, emoji }
            });

            // 4. Phát sự kiện Socket cho những người khác
            eventEmitter.emit(EVENTS.POST.REACTION_ADDED, { userId, postId, emoji });

            // [ABS-14.1 PLATINUM] Tính năng TIME OXYGEN cho bài viết tự hủy
            const post = await tx.post.findUnique({
                where: { uuid: postId },
                select: { isEphemeral: true, expiresAt: true }
            });

            if (post && post.isEphemeral && post.expiresAt) {
                let timeAdjustment = 0;
                if (emoji === '❤️') timeAdjustment = 10; // +10 phút
                if (emoji === '🔥') timeAdjustment = -10; // -10 phút

                if (timeAdjustment !== 0) {
                    const currentExpiresAt = new Date(post.expiresAt);
                    const newExpiresAt = new Date(currentExpiresAt.getTime() + timeAdjustment * 60000);
                    
                    await tx.post.update({
                        where: { uuid: postId },
                        data: { expiresAt: newExpiresAt }
                    });

                    // Phát Socket đặc biệt để cập nhật đồng hồ đếm ngược cho TOÀN BỘ mọi người
                    eventEmitter.emit('post_lifespan_updated', { 
                        postId, 
                        expiresAt: newExpiresAt,
                        adjustment: timeAdjustment 
                    });
                }
            }
            
            return { action: 'add_reaction', status: 'success', emoji: newReaction.emoji };
        });
    }

    /**
     * Kiểm tra trạng thái theo dõi (Dùng cho UI display).
     */
    async isFollowing(followerId, followingId) {
        return await Repository.isFollowing(followerId, followingId);
    }

    async listFollowers(userId, visitorId = null, limit = 50) {
        const userSelect = {
            uuid: true, username: true, identityDomain: true, fullName: true,
            avatar: true, bio: true, isVerified: true, coverPhoto: true, createdAt: true,
            _count: { select: { followers: true, following: true, posts: true } }
        };
        if (visitorId) {
            userSelect.followers = { where: { followerId: visitorId }, select: { followerId: true } };
        }

        const rows = await prisma.follow.findMany({
            where: { followingId: userId },
            include: {
                follower: { select: userSelect }
            },
            orderBy: { createdAt: 'desc' },
            take: Number(limit) || 50
        });

        return rows.map(row => ({
            ...row.follower,
            isFollowing: Boolean(row.follower.followers?.length)
        }));
    }

    async listFollowing(userId, visitorId = null, limit = 50) {
        const userSelect = {
            uuid: true, username: true, identityDomain: true, fullName: true,
            avatar: true, bio: true, isVerified: true, coverPhoto: true, createdAt: true,
            _count: { select: { followers: true, following: true, posts: true } }
        };
        if (visitorId) {
            userSelect.followers = { where: { followerId: visitorId }, select: { followerId: true } };
        }

        const rows = await prisma.follow.findMany({
            where: { followerId: userId },
            include: {
                following: { select: userSelect }
            },
            orderBy: { createdAt: 'desc' },
            take: Number(limit) || 50
        });

        return rows.map(row => ({
            ...row.following,
            isFollowing: Boolean(row.following.followers?.length)
        }));
    }

    async reportPost(reporterId, postId, reason = 'policy_violation') {
        await this._ensureModerationTables();
        const post = await prisma.post.findUnique({
            where: { uuid: postId },
            select: { userId: true, topic: true, content: true }
        });
        const hashtags = this._postgresTextArray(this._extractHashtags(post?.content));
        await prisma.$executeRaw`
            INSERT INTO post_reports (reporter_id, post_id, reason)
            VALUES (${reporterId}::uuid, ${postId}::uuid, ${reason})
            ON CONFLICT (reporter_id, post_id) DO UPDATE SET reason = EXCLUDED.reason, updated_at = NOW()
        `;
        await prisma.$executeRaw`
            INSERT INTO post_feedback (user_id, post_id, author_id, topic, hashtags, action, reason)
            VALUES (${reporterId}::uuid, ${postId}::uuid, ${post?.userId || null}::uuid, ${post?.topic || null}, ${hashtags}::text[], 'report', ${reason})
            ON CONFLICT (user_id, post_id) DO UPDATE
                SET action = 'report', reason = EXCLUDED.reason, author_id = EXCLUDED.author_id, topic = EXCLUDED.topic, hashtags = EXCLUDED.hashtags, updated_at = NOW()
        `;
        CacheService.invalidateFeedPatterns(reporterId).catch(() => {});
        return { action: 'report', status: 'success' };
    }

    async hidePost(userId, postId, reason = 'not_interested') {
        await this._ensureModerationTables();
        const post = await prisma.post.findUnique({
            where: { uuid: postId },
            select: { userId: true, topic: true, content: true }
        });
        const hashtags = this._postgresTextArray(this._extractHashtags(post?.content));
        await prisma.$executeRaw`
            INSERT INTO post_feedback (user_id, post_id, author_id, topic, hashtags, action, reason)
            VALUES (${userId}::uuid, ${postId}::uuid, ${post?.userId || null}::uuid, ${post?.topic || null}, ${hashtags}::text[], 'hide', ${reason})
            ON CONFLICT (user_id, post_id) DO UPDATE
                SET action = 'hide', reason = EXCLUDED.reason, author_id = EXCLUDED.author_id, topic = EXCLUDED.topic, hashtags = EXCLUDED.hashtags, updated_at = NOW()
        `;
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        return { action: 'hide_post', status: 'success' };
    }

    async markNotInterested(userId, postId, reason = 'not_interested') {
        await this._ensureModerationTables();
        const post = await prisma.post.findUnique({
            where: { uuid: postId },
            select: { userId: true, topic: true, content: true }
        });
        const hashtags = this._postgresTextArray(this._extractHashtags(post?.content));
        await prisma.$executeRaw`
            INSERT INTO post_feedback (user_id, post_id, author_id, topic, hashtags, action, reason)
            VALUES (${userId}::uuid, ${postId}::uuid, ${post?.userId || null}::uuid, ${post?.topic || null}, ${hashtags}::text[], 'not_interested', ${reason})
            ON CONFLICT (user_id, post_id) DO UPDATE
                SET action = 'not_interested', reason = EXCLUDED.reason, author_id = EXCLUDED.author_id, topic = EXCLUDED.topic, hashtags = EXCLUDED.hashtags, updated_at = NOW()
        `;
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        return { action: 'not_interested', status: 'success' };
    }

    async undoPostFeedback(userId, postId) {
        await this._ensureModerationTables();
        await prisma.$executeRaw`
            DELETE FROM post_feedback
            WHERE user_id = ${userId}::uuid
              AND post_id = ${postId}::uuid
        `;
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        return { action: 'undo_feedback', status: 'success' };
    }

    async blockUser(userId, targetUserId) {
        if (userId === targetUserId) throw new AppError('KhÃ´ng thá»ƒ cháº·n chÃ­nh mÃ¬nh.', 400);
        await this._ensureModerationTables();
        await prisma.$executeRaw`
            INSERT INTO user_blocks (user_id, target_user_id)
            VALUES (${userId}::uuid, ${targetUserId}::uuid)
            ON CONFLICT (user_id, target_user_id) DO NOTHING
        `;
        await Repository.deleteFollow(userId, targetUserId).catch(() => null);
        await Repository.deleteFollow(targetUserId, userId).catch(() => null);
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        return { action: 'block', status: 'success' };
    }

    async muteUser(userId, targetUserId) {
        if (userId === targetUserId) throw new AppError('KhÃ´ng thá»ƒ áº©n chÃ­nh mÃ¬nh.', 400);
        await this._ensureModerationTables();
        await prisma.$executeRaw`
            INSERT INTO user_mutes (user_id, target_user_id)
            VALUES (${userId}::uuid, ${targetUserId}::uuid)
            ON CONFLICT (user_id, target_user_id) DO NOTHING
        `;
        CacheService.invalidateFeedPatterns(userId).catch(() => {});
        return { action: 'mute', status: 'success' };
    }

    async _ensureModerationTables() {
        if (this._moderationReady) return;
        await prisma.$executeRawUnsafe(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS post_reports (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                reporter_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                post_id UUID NOT NULL REFERENCES posts(uuid) ON DELETE CASCADE,
                reason TEXT NOT NULL DEFAULT 'policy_violation',
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (reporter_id, post_id)
            )
        `);
        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS user_blocks (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                target_user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, target_user_id)
            )
        `);
        await prisma.$executeRawUnsafe(`
            CREATE TABLE IF NOT EXISTS user_mutes (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                target_user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, target_user_id)
            )
        `);
        await prisma.$executeRawUnsafe(`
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
        await prisma.$executeRawUnsafe(`ALTER TABLE post_feedback ADD COLUMN IF NOT EXISTS hashtags TEXT[] DEFAULT ARRAY[]::TEXT[]`);
        this._moderationReady = true;
    }

    _extractHashtags(content = '') {
        const matches = String(content || '').match(/#[\p{L}\p{N}_-]+/gu) || [];
        return [...new Set(matches.map(tag => tag.slice(1).trim().toLowerCase()).filter(Boolean))];
    }

    _postgresTextArray(values = []) {
        if (!Array.isArray(values) || values.length === 0) return '{}';
        const escaped = values.map(value => `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
        return `{${escaped.join(',')}}`;
    }

    /**
     * Các biện pháp bảo vệ tương tác: Chống bot và spam.
     */
    async _runInteractionSafeguards(userId) {
        const frequency = await CacheService.trackInteractionFrequency(userId);
        if (frequency > 30) {
            throw new AppError('Hoạt động quá nhanh. Vui lòng thử lại sau vài giây.', 429);
        }
    }
}

module.exports = new CivicService();
