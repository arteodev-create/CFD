const rateLimit = require('express-rate-limit');

const userOrIpKey = (req) => (req.user ? req.user.uuid : req.ip);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'Too many registration requests. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const verifyResendLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'Verification resend limit reached. Please wait a moment.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const postLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: {
    success: false,
    message: 'Post limit reached. Please wait before posting again.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const commentLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 80,
  message: {
    success: false,
    message: 'Comment limit reached. Please wait before replying again.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const messageLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: 'You are sending messages too quickly. Please slow down.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const likeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  message: {
    success: false,
    message: 'Too many likes too quickly. Please try again in a few minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const searchLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === 'development' ? 2000 : 500,
  message: {
    success: false,
    message: 'Search limit reached. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'Upload limit reached for this hour.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const utilityLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: {
    success: false,
    message: 'Utility action limit reached. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const voteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: {
    success: false,
    message: 'Vote limit reached. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const supportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: {
    success: false,
    message: 'Support request limit reached. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

const interactionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  message: {
    success: false,
    message: 'Too many actions too quickly. Please slow down for a moment.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: userOrIpKey
});

module.exports = {
  apiLimiter,
  authLimiter,
  postLimiter,
  commentLimiter,
  messageLimiter,
  likeLimiter,
  searchLimiter,
  uploadLimiter,
  utilityLimiter,
  registerLimiter,
  verifyResendLimiter,
  voteLimiter,
  supportLimiter,
  interactionLimiter
};
