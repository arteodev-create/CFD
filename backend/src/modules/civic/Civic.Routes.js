const express = require('express');
const CivicController = require('./Civic.Controller');
const { authenticate, optionalAuth } = require('../../middleware/Auth');
const { interactionLimiter } = require('../../middleware/RateLimit');

const router = express.Router();

/**
 * [AIS] Social Domain Routes
 * Chuẩn ABS v14.1 Platinum.
 */

// Tất cả các tương tác xã hội đều yêu cầu đã xác thực danh tính
router.get('/:uuid/status', optionalAuth, CivicController.getRelationshipStatus);
router.get('/:uuid/followers', optionalAuth, CivicController.listFollowers);
router.get('/:uuid/following', optionalAuth, CivicController.listFollowing);

router.use(authenticate);

router.post('/:uuid/toggle-follow', interactionLimiter, CivicController.toggleFollow);
router.post('/:uuid/block', interactionLimiter, CivicController.blockUser);
router.post('/:uuid/mute', interactionLimiter, CivicController.muteUser);

// Cảm xúc (Reactions)
router.post('/posts/:postId/react', interactionLimiter, CivicController.toggleReaction);
router.post('/posts/:postId/report', interactionLimiter, CivicController.reportPost);
router.post('/posts/:postId/hide', interactionLimiter, CivicController.hidePost);
router.post('/posts/:postId/not-interested', interactionLimiter, CivicController.notInterested);
router.delete('/posts/:postId/feedback', interactionLimiter, CivicController.undoPostFeedback);

module.exports = router;
