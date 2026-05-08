const prisma = require('../../config/Prisma.Client');
const Logger = require('../../infra/logging/Logger.Service');
const ContentUtils = require('../../utils/Content.Utils');
const StringUtils = require('../../utils/String.Utils');

const TOPIC_KEYWORDS = {
    AI: ['artificial intelligence', 'llm', 'gpt', 'chatgpt', 'openai', 'prompt', 'agent', 'machine learning', 'neural network'],
    Technology: ['code', 'coding', 'programming', 'javascript', 'typescript', 'react', 'node', 'backend', 'frontend', 'api', 'database', 'cloud'],
    Design: ['design', 'ux', 'ui', 'interface', 'prototype', 'figma', 'layout', 'brand', 'visual'],
    Music: ['music', 'song', 'album', 'track', 'concert', 'live', 'studio', 'vocal', 'guitar', 'producer'],
    Football: ['football', 'soccer', 'bong da', 'the thao vua', 'cau thu', 'tran dau', 'ghi ban', 'tien dao', 'thu mon', 'striker', 'keeper', 'league', 'goal'],
    Sports: ['sport', 'sports', 'the thao', 'basketball', 'tennis', 'fitness', 'workout', 'athlete', 'team', 'olympics'],
    Photography: ['photo', 'photography', 'camera', 'portrait', 'street photo', 'lens', 'lightroom', 'visual'],
    Books: ['book', 'reading', 'novel', 'author', 'library', 'chapter', 'literature', 'notes'],
    Food: ['food', 'cook', 'recipe', 'restaurant', 'cafe', 'coffee', 'kitchen', 'dinner'],
    Travel: ['travel', 'trip', 'city', 'flight', 'hotel', 'beach', 'mountain', 'destination'],
    Finance: ['finance', 'stock', 'market', 'invest', 'portfolio', 'crypto', 'bitcoin', 'economy'],
    Gaming: ['game', 'gaming', 'esports', 'steam', 'playstation', 'xbox', 'nintendo', 'gameplay'],
    Culture: ['culture', 'movie', 'film', 'series', 'anime', 'manga', 'theater', 'festival'],
    Work: ['work', 'productivity', 'team', 'meeting', 'office', 'career', 'focus', 'project'],
    Daily: ['daily', 'life', 'morning', 'home', 'routine', 'walk', 'weekend', 'family']
};

class TopicClassifierService {
    async resolveForPost(userId, content = '', options = {}) {
        const explicitTopic = this._cleanTopic(options.explicitTopic);
        const finalType = String(options.type || 'POST').toUpperCase();

        if (explicitTopic) {
            const analysis = this._result(explicitTopic, 1, 'explicit', ['User selected topic']);
            return this._withTopicRow(analysis);
        }

        if (finalType === 'COMMENT') {
            return { analysis: null, topic: null, topicId: null };
        }

        const authoredCount = await this._countAuthoredPosts(userId);
        const channelTopic = authoredCount >= 3 ? await this.getChannelTopic(userId) : null;
        const analysis = authoredCount < 3
            ? await this.analyze(content, { preferAI: true })
            : await this.analyzeLight(content, channelTopic);

        const resolved = await this._withTopicRow(analysis);
        if (authoredCount === 2 && resolved.topic) {
            this.refreshChannelTopic(userId).catch((error) => {
                Logger.warn(`[TopicClassifier] Channel topic refresh skipped: ${error.message}`);
            });
        }
        return resolved;
    }

    async analyze(content = '', options = {}) {
        const text = String(content || '').trim();
        const explicitTopic = this._cleanTopic(options.explicitTopic);
        if (explicitTopic) {
            return this._result(explicitTopic, 1, 'explicit', ['User selected topic']);
        }

        const localResult = await this._analyzeLocally(text);
        if (localResult?.confidence >= 0.65) return localResult;

        if (options.preferAI !== false) {
            const aiResult = await this._analyzeWithAIProvider(text).catch((error) => {
                Logger.warn(`[TopicClassifier] AI provider skipped: ${error.message}`);
                return null;
            });
            if (aiResult?.topic) return aiResult;
        }

        return localResult || this._result('General', 0.25, 'fallback', ['No strong topic signal']);
    }

    async analyzeLight(content = '', channelTopic = null) {
        const text = String(content || '').trim();
        const cleanChannelTopic = this._cleanTopic(channelTopic);
        if (cleanChannelTopic) {
            const channelResult = ContentUtils.analyzeLight(text, cleanChannelTopic, { keywordMap: TOPIC_KEYWORDS });
            if (channelResult?.source === 'channel-light-filter') {
                return this._result(channelResult.topic, channelResult.confidence, channelResult.source, channelResult.evidence);
            }
        }

        const local = await this._analyzeLocally(text);
        if (local?.confidence >= 0.7) return { ...local, source: 'light-local-filter' };
        if (cleanChannelTopic) return this._result(cleanChannelTopic, 0.5, 'channel-default', ['Default channel topic']);
        return local || this._result('General', 0.25, 'fallback', ['No strong topic signal']);
    }

    async getChannelTopic(userId) {
        if (!userId) return null;
        const firstPosts = await prisma.post.findMany({
            where: this._authoredPostWhere(userId),
            select: { topic: true },
            orderBy: { createdAt: 'asc' },
            take: 3
        });
        if (firstPosts.length < 3) return null;

        const counts = new Map();
        for (const post of firstPosts) {
            const topic = this._cleanTopic(post.topic);
            if (!topic) continue;
            counts.set(topic, (counts.get(topic) || 0) + 1);
        }
        if (counts.size === 0) return null;
        return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    }

    async refreshChannelTopic(userId) {
        const channelTopic = await this.getChannelTopic(userId);
        if (!channelTopic) return null;
        await prisma.user.updateMany({
            where: {
                uuid: userId,
                OR: [
                    { professionalCategory: null },
                    { professionalCategory: '' }
                ]
            },
            data: { professionalCategory: channelTopic }
        });
        return channelTopic;
    }

    async ensureTopic(topicName) {
        const name = this._cleanTopic(topicName) || 'General';
        const slug = await this._uniqueSlug(name);
        return prisma.topic.upsert({
            where: { name },
            update: { slug },
            create: { name, slug }
        });
    }

    async incrementPostCount(topicId) {
        if (!topicId) return;
        await prisma.topic.update({
            where: { uuid: topicId },
            data: { postCount: { increment: 1 } }
        }).catch((error) => Logger.warn(`[TopicClassifier] Topic post count skipped: ${error.message}`));
    }

    async _withTopicRow(analysis) {
        if (!analysis?.topic) return { analysis: null, topic: null, topicId: null };
        const topicRow = await this.ensureTopic(analysis.topic);
        return {
            analysis,
            topic: topicRow.name,
            topicId: topicRow.uuid
        };
    }

    async _countAuthoredPosts(userId) {
        if (!userId) return 0;
        return prisma.post.count({ where: this._authoredPostWhere(userId) });
    }

    _authoredPostWhere(userId) {
        return {
            userId,
            deletedAt: null,
            parentId: null,
            type: { in: ['POST', 'QUOTE', 'THREAD'] }
        };
    }

    async _analyzeLocally(text) {
        if (!text) return null;
        const dbTopics = await prisma.topic.findMany({ select: { name: true } }).catch(() => []);
        const local = ContentUtils.analyzeTopic(text, {
            extraTopics: dbTopics.map(topic => topic.name),
            keywordMap: TOPIC_KEYWORDS
        });
        return local
            ? this._result(local.topic, local.confidence, 'local-classifier', local.evidence)
            : null;
    }

    async _analyzeWithAIProvider(text) {
        if (!text || typeof fetch !== 'function') return null;
        if (process.env.OPENROUTER_API_KEY) {
            return this._analyzeWithChatCompletions({
                endpoint: 'https://openrouter.ai/api/v1/chat/completions',
                apiKey: process.env.OPENROUTER_API_KEY,
                model: process.env.OPENROUTER_TOPIC_MODEL || 'baidu/cobuddy:free',
                source: 'openrouter-classifier',
                extraHeaders: {
                    'HTTP-Referer': process.env.FRONTEND_URL || process.env.BASE_URL || 'https://arteosocial.com',
                    'X-Title': 'Arteo Topic Classifier'
                }
            }, text);
        }

        if (process.env.OPENAI_API_KEY) {
            return this._analyzeWithChatCompletions({
                endpoint: 'https://api.openai.com/v1/chat/completions',
                apiKey: process.env.OPENAI_API_KEY,
                model: process.env.OPENAI_TOPIC_MODEL || 'gpt-4o-mini',
                source: 'openai-classifier'
            }, text);
        }

        return null;
    }

    async _analyzeWithChatCompletions(provider, text) {
        const candidateTopics = Object.keys(TOPIC_KEYWORDS).join(', ');
        const response = await fetch(provider.endpoint, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${provider.apiKey}`,
                'Content-Type': 'application/json',
                ...(provider.extraHeaders || {})
            },
            body: JSON.stringify({
                model: provider.model,
                temperature: 0,
                response_format: { type: 'json_object' },
                messages: [
                    {
                        role: 'system',
                        content: `Classify the post into one concise topic. Prefer one of: ${candidateTopics}. Return JSON with topic, confidence, evidence. In Vietnamese, the word "ai" often means "who/someone"; do not classify as AI unless the post is about artificial intelligence, LLMs, ChatGPT, models, prompts, agents, or machine learning. Sports words like "bóng đá" or "thể thao" should be Football or Sports.`
                    },
                    { role: 'user', content: text.slice(0, 4000) }
                ]
            })
        });
        if (!response.ok) throw new Error(`${provider.source} request failed: ${response.status}`);
        const data = await response.json();
        const parsed = JSON.parse(data?.choices?.[0]?.message?.content || '{}');
        const topic = this._cleanTopic(parsed.topic);
        if (!topic) return null;
        const confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0.75));
        const evidence = Array.isArray(parsed.evidence) ? parsed.evidence.slice(0, 6).map(String) : ['AI classifier'];
        return this._result(topic, confidence, provider.source, evidence);
    }

    _result(topic, confidence, source, evidence) {
        return {
            topic: this._cleanTopic(topic) || 'General',
            confidence,
            source,
            evidence: Array.isArray(evidence) ? evidence : []
        };
    }

    _cleanTopic(topic) {
        const clean = String(topic || '').replace(/^#/, '').trim();
        if (!clean) return null;
        return clean.slice(0, 50);
    }

    _slug(topic) {
        return StringUtils.slugify(topic) || 'general';
    }

    async _uniqueSlug(topic) {
        const base = this._slug(topic);
        const existing = await prisma.topic.findFirst({
            where: {
                slug: base,
                NOT: { name: topic }
            },
            select: { uuid: true }
        }).catch(() => null);
        return existing ? `${base}-${this._normalizeText(topic).slice(0, 6).replace(/[^a-z0-9]/g, '') || 'topic'}` : base;
    }

    _normalizeText(text) {
        return ContentUtils.normalizeText(text);
    }

    _extractHashtags(text) {
        return ContentUtils.extractHashtags(text);
    }

    _escapeRegExp(text) {
        return ContentUtils.escapeRegExp(text);
    }
}

module.exports = new TopicClassifierService();
