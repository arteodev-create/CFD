const Logger = require('../infra/logging/Logger.Service');
const fs = require('fs');
const path = require('path');

/**
 * Content Utilities
 * Shared taxonomy and lightweight topic filtering for posts, feeds, and search.
 */
class ContentUtils {
    constructor() {
        this.LEARNED_FILE = path.join(__dirname, '../data/learnedKeywords.json');
        this.TOPICS = {
            AI: ['artificial intelligence', 'llm', 'gpt', 'chatgpt', 'openai', 'prompt', 'agent', 'ranking', 'algorithm', 'machine learning', 'eval'],
            Technology: ['code', 'coding', 'programming', 'javascript', 'typescript', 'python', 'react', 'node', 'backend', 'frontend', 'database', 'api', 'cloud', 'cybersecurity'],
            Crypto: ['btc', 'bitcoin', 'eth', 'ethereum', 'solana', 'blockchain', 'web3', 'nft', 'defi', 'token', 'wallet'],
            Science: ['physics', 'chemistry', 'biology', 'astronomy', 'space', 'nasa', 'spacex', 'evolution', 'quantum', 'research'],
            Business: ['entrepreneur', 'startup', 'founder', 'ceo', 'management', 'leadership', 'marketing', 'revenue', 'scale'],
            Finance: ['finance', 'invest', 'stock', 'market', 'nasdaq', 'portfolio', 'asset', 'debt', 'economy', 'tax', 'wealth'],
            Gaming: ['game', 'gaming', 'gamer', 'playstation', 'xbox', 'nintendo', 'steam', 'esports', 'twitch', 'streamer', 'gameplay'],
            Music: ['music', 'song', 'singer', 'band', 'album', 'track', 'spotify', 'concert', 'festival', 'lyrics', 'producer', 'dj', 'studio'],
            Culture: ['movie', 'film', 'cinema', 'actor', 'director', 'netflix', 'series', 'tv show', 'anime', 'manga', 'culture'],
            Design: ['art', 'artist', 'painting', 'sketch', 'illustration', 'photoshop', 'design', 'ui', 'ux', 'creative', 'photography', 'figma'],
            Football: ['football', 'soccer', 'bong da', 'the thao vua', 'cau thu', 'tran dau', 'ghi ban', 'tien dao', 'thu mon', 'striker', 'keeper', 'league', 'goal'],
            Sports: ['sport', 'sports', 'the thao', 'basketball', 'nba', 'tennis', 'fitness', 'workout', 'athlete', 'team', 'olympics'],
            Health: ['health', 'doctor', 'hospital', 'medical', 'vaccine', 'mental health', 'meditation', 'nutrition', 'skincare'],
            Food: ['food', 'cook', 'chef', 'recipe', 'restaurant', 'cafe', 'pizza', 'burger', 'sushi', 'coffee', 'wine', 'dinner'],
            Travel: ['travel', 'trip', 'vacation', 'tourism', 'destination', 'passport', 'flight', 'hotel', 'airbnb', 'beach', 'mountain'],
            Fashion: ['fashion', 'style', 'outfit', 'clothing', 'shoes', 'accessories', 'makeup', 'beauty', 'model', 'designer', 'brand'],
            Books: ['book', 'read', 'reading', 'novel', 'story', 'fiction', 'literature', 'author', 'writer', 'library', 'chapter'],
            Politics: ['politics', 'government', 'president', 'law', 'legal', 'vote', 'election', 'campaign', 'democracy', 'news'],
            Writing: ['write', 'writing', 'blog', 'blogger', 'journal', 'essay', 'article', 'content', 'copywriting', 'storytelling'],
            Work: ['work', 'productivity', 'team', 'meeting', 'office', 'career', 'focus', 'project'],
            Daily: ['daily', 'life', 'morning', 'home', 'routine', 'walk', 'weekend', 'family']
        };

        this._loadLearnedKeywords();
    }

    analyzeTopic(content, options = {}) {
        const text = String(content || '').trim();
        if (!text) return null;

        const normalized = this.normalizeText(text);
        const hashtags = this.extractHashtags(text);
        const topicNames = new Set([
            ...Object.keys(this.TOPICS),
            ...(Array.isArray(options.extraTopics) ? options.extraTopics : [])
        ].filter(Boolean));

        let best = null;
        for (const topic of topicNames) {
            const scored = this.scoreTopic(text, topic, {
                normalized,
                hashtags,
                keywords: options.keywordMap?.[topic]
            });
            if (!best || scored.score > best.score) best = scored;
        }

        if (!best || best.score <= 0) return null;
        return {
            topic: best.topic,
            confidence: this.scoreToConfidence(best.score),
            score: best.score,
            source: 'content-utils',
            evidence: best.evidence.slice(0, 6)
        };
    }

    analyzeLight(content, channelTopic, options = {}) {
        const cleanTopic = this.cleanTopic(channelTopic);
        if (cleanTopic) {
            const channelScore = this.scoreTopic(content, cleanTopic, {
                keywords: options.keywordMap?.[cleanTopic]
            });
            if (channelScore.score > 0) {
                return {
                    topic: cleanTopic,
                    confidence: Math.min(0.9, 0.55 + channelScore.score / 20),
                    score: channelScore.score,
                    source: 'channel-light-filter',
                    evidence: channelScore.evidence.slice(0, 4)
                };
            }
        }

        const local = this.analyzeTopic(content, options);
        if (local?.confidence >= Number(options.minLocalConfidence || 0.7)) {
            return { ...local, source: 'light-local-filter' };
        }

        if (cleanTopic) {
            return {
                topic: cleanTopic,
                confidence: 0.5,
                score: 0,
                source: 'channel-default',
                evidence: ['Default channel topic']
            };
        }

        return local;
    }

    scoreTopic(content, topic, options = {}) {
        const cleanTopic = this.cleanTopic(topic);
        const normalized = options.normalized || this.normalizeText(content);
        const hashtags = options.hashtags || this.extractHashtags(content);
        const topicKey = this.normalizeText(cleanTopic);
        const includeTopicKey = !(topicKey === 'ai');
        const keywords = [
            ...(includeTopicKey ? [topicKey] : []),
            ...(options.keywords || this.TOPICS[cleanTopic] || []).map(keyword => this.normalizeText(keyword))
        ].filter(Boolean);

        let score = 0;
        const evidence = [];
        for (const keyword of new Set(keywords)) {
            const hit = keyword.includes(' ')
                ? normalized.includes(keyword)
                : new RegExp(`(^|[^a-z0-9])${this.escapeRegExp(keyword)}([^a-z0-9]|$)`, 'i').test(normalized);
            if (!hit) continue;
            score += keyword === topicKey ? 5 : 2;
            evidence.push(keyword);
        }

        if (hashtags.some(tag => tag === topicKey || keywords.includes(tag))) {
            score += 8;
            evidence.push(`#${topicKey}`);
        }

        return { topic: cleanTopic, score, evidence };
    }

    detectTopic(content) {
        return this.analyzeTopic(content)?.topic || null;
    }

    extractHashtags(content) {
        return Array.from(new Set((String(content || '').match(/#[\p{L}\p{N}_-]+/gu) || [])
            .map(tag => this.normalizeText(tag.slice(1)))
            .filter(Boolean)));
    }

    normalizeText(value) {
        return String(value || '')
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[đĐ]/g, 'd')
            .replace(/[_-]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    cleanTopic(topic) {
        const clean = String(topic || '').replace(/^#/, '').trim();
        if (!clean) return null;
        return clean.slice(0, 50);
    }

    scoreToConfidence(score) {
        return Math.max(0.35, Math.min(0.95, 0.4 + Number(score || 0) / 20));
    }

    learnTopic(topic, keywords = []) {
        const cleanTopic = this.cleanTopic(topic);
        if (!cleanTopic) return;

        const learnedKeywords = [cleanTopic, ...(Array.isArray(keywords) ? keywords : [keywords])]
            .map(keyword => this.normalizeText(keyword))
            .filter(Boolean);

        if (!this.TOPICS[cleanTopic]) this.TOPICS[cleanTopic] = [];

        let changed = false;
        for (const keyword of learnedKeywords) {
            if (!this.TOPICS[cleanTopic].includes(keyword)) {
                this.TOPICS[cleanTopic].push(keyword);
                changed = true;
            }
        }

        if (changed) {
            Logger.info(`[ContentUtils] Learned topic keywords for "${cleanTopic}"`);
            this._persistLearnedKeywords(cleanTopic, learnedKeywords);
        }
    }

    escapeRegExp(text) {
        return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    _loadLearnedKeywords() {
        try {
            if (!fs.existsSync(this.LEARNED_FILE)) return;
            const learned = JSON.parse(fs.readFileSync(this.LEARNED_FILE, 'utf8'));
            Object.entries(learned).forEach(([topic, keywords]) => {
                const cleanTopic = this.cleanTopic(topic);
                if (!cleanTopic) return;
                if (!this.TOPICS[cleanTopic]) this.TOPICS[cleanTopic] = [];
                (Array.isArray(keywords) ? keywords : []).forEach(keyword => {
                    const normalized = this.normalizeText(keyword);
                    if (normalized && !this.TOPICS[cleanTopic].includes(normalized)) {
                        this.TOPICS[cleanTopic].push(normalized);
                    }
                });
            });
            Logger.info('[ContentUtils] Topic taxonomy loaded with learned keywords.');
        } catch (error) {
            Logger.error('[ContentUtils] Initialization failure:', error.message);
        }
    }

    _persistLearnedKeywords(topic, keywords) {
        try {
            const dir = path.dirname(this.LEARNED_FILE);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

            const learned = fs.existsSync(this.LEARNED_FILE)
                ? JSON.parse(fs.readFileSync(this.LEARNED_FILE, 'utf8'))
                : {};
            if (!learned[topic]) learned[topic] = [];

            for (const keyword of keywords) {
                if (!learned[topic].includes(keyword)) learned[topic].push(keyword);
            }
            fs.writeFileSync(this.LEARNED_FILE, JSON.stringify(learned, null, 2));
        } catch (error) {
            Logger.error('[ContentUtils] Persistence failure:', error.message);
        }
    }
}

module.exports = new ContentUtils();
