const Logger = require('../../../infra/logging/Logger.Service');
const { POST_STATUS, POST_TYPES } = require('../../../core/Constants');
const { DEFAULT_DOMAIN, isEmail, parseHandle, normalizeUsername } = require('../IdentityHandle');

class UserQueryRepository {
    constructor(model, prisma) {
        this.model = model;
        this.prisma = prisma;
        this._moderationReady = false;
    }

    async _ensureModerationTables() {
        if (this._moderationReady) return;
        await this.prisma.$executeRawUnsafe(`
            CREATE EXTENSION IF NOT EXISTS pgcrypto;
            CREATE TABLE IF NOT EXISTS user_blocks (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                target_user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, target_user_id)
            );
            CREATE TABLE IF NOT EXISTS user_mutes (
                uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                target_user_id UUID NOT NULL REFERENCES users(uuid) ON DELETE CASCADE,
                created_at TIMESTAMP NOT NULL DEFAULT NOW(),
                UNIQUE (user_id, target_user_id)
            );
        `);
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

    get _standardSelect() {
        return {
            ...this._mutationSelect,
            _count: {
                select: {
                    followers: true,
                    following: true,
                    posts: {
                        where: {
                            deletedAt: null,
                            status: POST_STATUS.PUBLISHED,
                            type: { in: [POST_TYPES.POST, POST_TYPES.THREAD] }
                        }
                    }
                }
            },
            followers: { take: 3, orderBy: { createdAt: 'desc' }, select: { follower: { select: { avatar: true, username: true, identityDomain: true } } } }
        };
    }

    get _mutationSelect() {
        return {
            uuid: true, supabaseAuthId: true, username: true, identityDomain: true, actorUri: true, inboxUrl: true, outboxUrl: true, email: true, password: true,
            fullName: true, isVerified: true, role: true, status: true,
            isAdmin: true, avatar: true, language: true, bio: true, location: true,
            isPrivate: true,
            coverPhoto: true, website: true, createdAt: true,
            headline: true, professionalCategory: true, pronouns: true, company: true,
            githubHandle: true, twitterHandle: true, instagramHandle: true,
            facebookHandle: true, linkedinHandle: true,
            birthday: true, socialLinks: true, skills: true, emailVerified: true
        };
    }

    _mapEntity(user) {
        if (!user) return null;
        const { _count, followers, ...userData } = user;
        return {
            ...userData,
            followersCount: _count?.followers || 0,
            followingCount: _count?.following || 0,
            postsCount: _count?.posts || 0,
            followerAvatars: followers?.map(f => f.follower?.avatar).filter(Boolean) || []
        };
    }

    _isMissingOptionalSocialTable(error) {
        const message = String(error?.message || '').toLowerCase();
        return error?.code === 'P2021' && (
            message.includes('public.follows') ||
            message.includes('public.posts')
        );
    }

    async _findBasicByIdentifier(key) {
        const where = this._identifierWhere(key);
        return await this.model.findFirst({
            where,
            select: this._mutationSelect
        });
    }

    _identifierWhere(key, domain = DEFAULT_DOMAIN) {
        const raw = String(key || '').trim();
        if (isEmail(raw)) {
            return { email: { equals: raw, mode: 'insensitive' }, deletedAt: null };
        }

        const parsed = parseHandle(raw, domain);
        return {
            username: { equals: parsed.username, mode: 'insensitive' },
            identityDomain: { equals: parsed.domain, mode: 'insensitive' },
            deletedAt: null
        };
    }

    async _findBasicByUuid(uuid) {
        return await this.model.findUnique({ where: { uuid }, select: this._mutationSelect });
    }

    async findByIdentifier(key, visitorId = null, domain = DEFAULT_DOMAIN) {
        try {
            let user;
            const where = this._identifierWhere(key, domain);
            try {
                user = await this.model.findFirst({
                    where,
                    select: this._standardSelect
                });
            } catch (error) {
                if (!this._isMissingOptionalSocialTable(error)) throw error;
                Logger.warn('[UserQueryRepository:findByIdentifier] Social tables unavailable; using identity-only select.');
                user = await this._findBasicByIdentifier(key);
            }
            if (!user) return null;
            const mapped = this._mapEntity(user);
            if (visitorId) {
                try {
                    mapped.isFollowing = !!(await this.findFollowRelationship(visitorId, user.uuid));
                } catch (error) {
                    if (!this._isMissingOptionalSocialTable(error)) throw error;
                    mapped.isFollowing = false;
                }
            }
            return mapped;
        } catch (error) { 
            Logger.error(`[UserQueryRepository:findByIdentifier] Critical Database Error: ${error.message}`, error);
            throw error; // Re-throw to let the controller handle it as 500
        }
    }

    async findByUuid(uuid, visitorId = null) {
        try {
            let user;
            try {
                user = await this.model.findUnique({ where: { uuid }, select: this._standardSelect });
            } catch (error) {
                if (!this._isMissingOptionalSocialTable(error)) throw error;
                Logger.warn('[UserQueryRepository:findByUuid] Social tables unavailable; using identity-only select.');
                user = await this._findBasicByUuid(uuid);
            }
            if (!user) return null;
            const mapped = this._mapEntity(user);
            if (visitorId) {
                try {
                    mapped.isFollowing = !!(await this.findFollowRelationship(visitorId, user.uuid));
                } catch (error) {
                    if (!this._isMissingOptionalSocialTable(error)) throw error;
                    mapped.isFollowing = false;
                }
            }
            return mapped;
        } catch (error) { 
            Logger.error(`[UserQueryRepository:findByUuid] Critical Database Error: ${error.message}`, error);
            throw error;
        }
    }

    async findFollowRelationship(followerId, followingId) {
        return await this.prisma.follow.findUnique({ where: { followerId_followingId: { followerId, followingId } } });
    }

    async searchUsers(query, limit = 20, visitorId = null) {
        const parsed = parseHandle(query);
        const usernameQuery = normalizeUsername(query);
        const hiddenUserIds = await this._hiddenUserIds(visitorId);
        const users = await this.model.findMany({
            where: {
                OR: [
                    { username: { contains: usernameQuery, mode: 'insensitive' } },
                    { fullName: { contains: query, mode: 'insensitive' } },
                    { identityDomain: { contains: parsed.domain, mode: 'insensitive' } }
                ],
                deletedAt: null,
                status: 'ACTIVE',
                ...(hiddenUserIds.length > 0 ? { uuid: { notIn: hiddenUserIds } } : {})
            },
            select: this._standardSelect,
            take: parseInt(limit),
            orderBy: { createdAt: 'desc' }
        });
        return users;
    }

    async findSuggestions(userId, limit = 3) {
        const whereClause = {
            deletedAt: null,
            status: 'ACTIVE'
        };

        // Nếu có userId, loại bỏ chính mình và những người đã theo dõi
        if (userId) {
            whereClause.uuid = { not: userId };
            whereClause.followers = { none: { followerId: userId } };
            const hiddenUserIds = await this._hiddenUserIds(userId);
            if (hiddenUserIds.length > 0) whereClause.uuid = { not: userId, notIn: hiddenUserIds };
        }

        const users = await this.model.findMany({
            where: whereClause,
            select: this._standardSelect,
            take: parseInt(limit),
            orderBy: { createdAt: 'desc' }
        });
        return users.map(u => this._mapEntity(u));
    }

}

module.exports = UserQueryRepository;
