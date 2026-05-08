# Arteo Social SEO Launch Checklist

Use this after deploying the production domain.

## Required environment

- `FRONTEND_URL=https://arteosocial.com`
- `BASE_URL=https://arteosocial.com`
- `DOMAIN=arteosocial.com`
- Frontend must serve `/Arteo_Thumnail.jpg`.
- Public profile and post URLs should resolve with server-rendered meta HTML for crawlers.

## URLs to verify

- `https://arteosocial.com/home`
- `https://arteosocial.com/{username}`
- `https://arteosocial.com/{username}/photo`
- `https://arteosocial.com/{username}/header_photo`
- `https://arteosocial.com/{username}/status/{postId}`
- `https://arteosocial.com/{username}/status/{postId}/photo/1`
- `https://arteosocial.com/sitemap.xml`
- `https://arteosocial.com/robots.txt`
- `https://arteosocial.com/og/profile/{username}.svg`
- `https://arteosocial.com/og/post/{postId}.svg`

## Debuggers

- Facebook Sharing Debugger: `https://developers.facebook.com/tools/debug/`
- X Card Validator: `https://cards-dev.twitter.com/validator`
- LinkedIn Post Inspector: `https://www.linkedin.com/post-inspector/`
- Zalo sharing debugger: `https://developers.zalo.me/tools/debug-sharing`

## Pass criteria

- Preview title matches the public profile, post, or photo URL.
- Preview image is the post media/profile media, otherwise `Arteo_Thumnail.jpg`.
- Canonical URL is the exact public URL.
- `robots.txt` allows public pages and points to the sitemap.
- `sitemap.xml` includes public profile, post, profile photo, header photo, and post photo URLs.
