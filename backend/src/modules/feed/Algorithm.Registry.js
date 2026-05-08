const Logger = require('../../infra/logging/Logger.Service');

/**
 * AlgorithmRegistry: The central hub for discovery components.
 * Standardized for ABS v15.0 Platinum.
 */
class AlgorithmRegistry {
    constructor() {
        this.blocks = new Map();
        this.plugins = new Map();
    }

    /**
     * Registers a suite of blocks from a verified plugin.
     */
    registerPlugin(pluginUuid, blocks) {
        Logger.info(`[AlgorithmRegistry] Registering blocks for plugin: ${pluginUuid}`);
        
        if (!Array.isArray(blocks)) {
            Logger.warn(`[AlgorithmRegistry] Invalid blocks metadata for plugin ${pluginUuid}`);
            return;
        }

        blocks.forEach(block => {
            const blockId = `${pluginUuid}:${block.id}`;
            this.blocks.set(blockId, {
                ...block,
                pluginUuid,
                registeredAt: new Date()
            });
        });

        this.plugins.set(pluginUuid, blocks.map(b => b.id));
    }

    /**
     * Resolves a block definition by its global ID.
     */
    getBlock(blockId) {
        return this.blocks.get(blockId);
    }

    /**
     * Lists all available discovery blocks.
     */
    listAllBlocks() {
        return Array.from(this.blocks.values());
    }

    /**
     * Internal: Executes a block's logic.
     * Note: In a real environment, this would involve sandboxed JS execution for safety.
     */
    async executeBlock(blockId, posts, config, context) {
        const block = this.getBlock(blockId);
        const fallbackId = String(blockId || '').split(':').pop();
        const id = String(block?.id || fallbackId || '').toLowerCase();

        if (!block) {
            Logger.warn(`[AlgorithmRegistry] Executing known fallback block without registry metadata: ${blockId}`);
        } else {
            Logger.info(`[AlgorithmRegistry] Executing block: ${blockId}`);
        }
        
        const handlers = {
            fresh_relevance: () => this._scoreFreshness(posts, 18),
            conversation_depth: () => this._scoreInteractions(posts, { replies: 3, quotes: 2.5, reposts: 1.5, likes: 0.8 }),
            media_depth: () => this._scoreMedia(posts, 12),
            save_value: () => this._scoreSaves(posts, 3),
            low_effort_guard: () => this._filterLowEffort(posts),
            music_listener_match: () => this._scoreTopic(posts, ['music', 'studio', 'live', 'vocal', 'song', 'chorus', 'acoustic'], 90),
            football_tactics_match: () => this._scoreTopic(posts, ['football', 'training', 'tactics', 'match', 'striker', 'keeper'], 90),
            daily_life_match: () => this._scoreTopic(posts, ['daily life', 'daily', 'work', 'cafe', 'coffee', 'run'], 90),
            books_learning_match: () => this._scoreTopic(posts, ['books', 'book', 'learning', 'note', 'study'], 90),
            photo_visual_match: () => this._scoreTopic(posts, ['photography', 'photo', 'visual', 'light', 'media'], 90),
            author_diversity: () => this._limitBy(posts, post => post.userId || post.user?.uuid, 1),
            topic_diversity: () => this._limitBy(posts, post => post.topic || 'untagged', 4),
            duplicate_collapse: () => this._collapseDuplicates(posts)
        };

        return handlers[id] ? handlers[id]() : posts;
    }

    _scoreFreshness(posts, weight) {
        return posts.map(post => {
            const ageHours = Math.max(0, (Date.now() - new Date(post.createdAt).getTime()) / 36e5);
            const boost = Math.max(0, 1 - ageHours / 72) * weight;
            return { ...post, _score: (post._score || 0) + boost };
        });
    }

    _scoreInteractions(posts, weights) {
        return posts.map(post => {
            const stats = post.stats || {};
            const boost =
                (Number(stats.replyCount) || 0) * weights.replies +
                (Number(stats.quoteCount) || 0) * weights.quotes +
                (Number(stats.repostCount) || 0) * weights.reposts +
                (Number(stats.likeCount) || 0) * weights.likes;
            return { ...post, _score: (post._score || 0) + boost };
        });
    }

    _scoreMedia(posts, weight) {
        return posts.map(post => {
            const hasMedia = Array.isArray(post.media) && post.media.length > 0;
            return { ...post, _score: (post._score || 0) + (hasMedia ? weight : 0) };
        });
    }

    _scoreSaves(posts, weight) {
        return posts.map(post => {
            const boost = (Number(post.stats?.bookmarkCount) || Number(post.stats?.saveCount) || 0) * weight;
            return { ...post, _score: (post._score || 0) + boost };
        });
    }

    _scoreTopic(posts, keywords, weight) {
        return posts.map(post => {
            const haystack = [post.topic, post.content, post.user?.professionalCategory, post.user?.headline]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            const matches = keywords.filter(keyword => haystack.includes(keyword)).length;
            return { ...post, _score: (post._score || 0) + (matches > 0 ? weight + matches * 2 : 0) };
        });
    }

    _filterLowEffort(posts) {
        return posts.filter(post => String(post.content || '').trim().split(/\s+/).length >= 3);
    }

    _limitBy(posts, keyFn, limit) {
        const seen = new Map();
        return posts.filter(post => {
            const key = String(keyFn(post) || '').toLowerCase();
            if (!key) return true;
            const count = seen.get(key) || 0;
            if (count >= limit) return false;
            seen.set(key, count + 1);
            return true;
        });
    }

    _collapseDuplicates(posts) {
        const seen = new Set();
        return posts.filter(post => {
            const text = String(post.content || '').toLowerCase().replace(/\s+/g, ' ').slice(0, 90);
            if (!text || seen.has(text)) return false;
            seen.add(text);
            return true;
        });
    }
}

module.exports = new AlgorithmRegistry();
