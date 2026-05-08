const CivicService = require('./Civic.Service');
const AsyncHandler = require('../../middleware/AsyncHandler');
const { BadRequestError } = require('../../core/Errors');
const TransformUtils = require('../../utils/Transform.Utils');

/**
 * [AIS] CivicController
 * API Surface cho các tương tác dân sự trong hệ thống Arteo.
 * Arteo Platform Edition.
 */
class CivicController {
    
    /**
     * POST /api/civic/:uuid/toggle-follow
     * Chuyển đổi trạng thái theo dõi công dân.
     */
    toggleFollow = AsyncHandler(async (req, res) => {
        const { uuid } = req.params;
        const followerId = req.user.uuid;

        if (!uuid) throw new BadRequestError('Cần cung cấp định danh công dân.');

        const result = await CivicService.toggleFollow(followerId, uuid);
        
        res.status(200).json({
            success: true,
            data: result,
            message: result.action === 'follow' ? 'Đã bắt đầu theo dõi công dân.' : 'Đã bỏ theo dõi công dân.'
        });
    });

    /**
     * GET /api/civic/:uuid/status
     * Kiểm tra trạng thái quan hệ dân sự với công dân khác.
     */
    getRelationshipStatus = AsyncHandler(async (req, res) => {
        const { uuid } = req.params;
        const followerId = req.user?.uuid;
        if (!followerId) {
            return res.status(200).json({
                success: true,
                data: { isFollowing: false }
            });
        }

        const isFollowing = await CivicService.isFollowing(followerId, uuid);

        res.status(200).json({
            success: true,
            data: { isFollowing }
        });
    });

    listFollowers = AsyncHandler(async (req, res) => {
        const users = await CivicService.listFollowers(req.params.uuid, req.user?.uuid, req.query.limit);
        res.success({ users: users.map(user => TransformUtils.formatUser(user)) });
    });

    listFollowing = AsyncHandler(async (req, res) => {
        const users = await CivicService.listFollowing(req.params.uuid, req.user?.uuid, req.query.limit);
        res.success({ users: users.map(user => TransformUtils.formatUser(user)) });
    });

    /**
     * POST /api/civic/posts/:postId/react
     * Chuyển đổi trạng thái cảm xúc dân sự cho bài viết.
     */
    toggleReaction = AsyncHandler(async (req, res) => {
        const { postId } = req.params;
        const { emoji } = req.body;
        const userId = req.user.uuid;

        if (!postId || !emoji) throw new BadRequestError('Cần cung cấp bài viết và cảm xúc.');

        const result = await CivicService.toggleReaction(userId, postId, emoji);

        res.status(200).json({
            success: true,
            data: result
        });
    });

    reportPost = AsyncHandler(async (req, res) => {
        const result = await CivicService.reportPost(req.user.uuid, req.params.postId, req.body.reason);
        res.success(result, { message: 'Report submitted.' });
    });

    blockUser = AsyncHandler(async (req, res) => {
        const result = await CivicService.blockUser(req.user.uuid, req.params.uuid);
        res.success(result, { message: 'User blocked.' });
    });

    muteUser = AsyncHandler(async (req, res) => {
        const result = await CivicService.muteUser(req.user.uuid, req.params.uuid);
        res.success(result, { message: 'User muted.' });
    });

    hidePost = AsyncHandler(async (req, res) => {
        const result = await CivicService.hidePost(req.user.uuid, req.params.postId, req.body.reason);
        res.success(result, { message: 'Post hidden.' });
    });

    notInterested = AsyncHandler(async (req, res) => {
        const result = await CivicService.markNotInterested(req.user.uuid, req.params.postId, req.body.reason);
        res.success(result, { message: 'Feedback saved.' });
    });

    undoPostFeedback = AsyncHandler(async (req, res) => {
        const result = await CivicService.undoPostFeedback(req.user.uuid, req.params.postId);
        res.success(result, { message: 'Feedback undone.' });
    });
}

module.exports = new CivicController();
