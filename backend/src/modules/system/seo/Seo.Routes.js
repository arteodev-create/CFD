const express = require('express');
const SeoController = require('./Seo.Controller');

const router = express.Router();

router.get('/og/profile/:username.svg', SeoController.profileOg);
router.get('/og/post/:id.svg', SeoController.postOg);

router.get('/home', SeoController.renderPage);
router.get('/:username/status/:id/photo/:mediaIndex', SeoController.renderPage);
router.get('/:username/status/:id', SeoController.renderPage);
router.get('/:username/photo', SeoController.renderPage);
router.get('/:username/header_photo', SeoController.renderPage);
router.get('/:username', SeoController.renderPage);

module.exports = router;
