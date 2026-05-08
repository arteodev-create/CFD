const SeoService = require('./Seo.Service');
const Logger = require('../../../infra/logging/Logger.Service');

class SeoController {
    static async renderPage(req, res, next) {
        try {
            const html = await SeoService.renderHtml(req);
            res.header('Content-Type', 'text/html; charset=utf-8');
            res.header('Cache-Control', 'public, max-age=300, s-maxage=900');
            res.status(200).send(html);
        } catch (error) {
            Logger.error('[SeoController] Failed to render SEO HTML', { path: req.path, error: error.message });
            next(error);
        }
    }

    static async profileOg(req, res, next) {
        try {
            const svg = await SeoService.getProfileOgSvg(req.params.username);
            res.type('image/svg+xml');
            res.header('Cache-Control', 'public, max-age=900, s-maxage=86400');
            res.status(200).send(svg);
        } catch (error) {
            next(error);
        }
    }

    static async postOg(req, res, next) {
        try {
            const svg = await SeoService.getPostOgSvg(req.params.id);
            res.type('image/svg+xml');
            res.header('Cache-Control', 'public, max-age=900, s-maxage=86400');
            res.status(200).send(svg);
        } catch (error) {
            next(error);
        }
    }
}

module.exports = SeoController;
