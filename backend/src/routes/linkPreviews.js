import express from 'express';
import { config } from '../config/env.js';
import { findInvite, findPublicStory } from '../services/sharingService.js';

// Serves the app's own page for shared links, with a title and description for
// that link. Chat apps and social sites read these without running the app.

const router = express.Router();

const PAGE_CACHE_MS = 60 * 1000;
const PREVIEW_BLOCK = /<!-- preview:start -->[\s\S]*<!-- preview:end -->/;

let cachedPage = null;
let cachedAt = 0;

const loadPage = async () => {
  if (cachedPage && Date.now() - cachedAt < PAGE_CACHE_MS) return cachedPage;

  try {
    const response = await fetch(`${config.frontendUrl}/index.html`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Frontend returned ${response.status}`);
    cachedPage = await response.text();
    cachedAt = Date.now();
  } catch (error) {
    if (!cachedPage) throw error;
    console.error('Using an older copy of the page:', error);
  }

  return cachedPage;
};

const escapeHtml = (text) => text
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const shorten = (text, maxLength) => (
  text.length <= maxLength ? text : `${text.slice(0, maxLength - 1).trimEnd()}…`
);

const renderPreview = ({ title, description, path }) => {
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);

  return `<title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}" />
    <meta name="robots" content="noindex" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="One Word Story" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDescription}" />
    <meta property="og:url" content="${escapeHtml(config.frontendUrl + path)}" />
    <meta property="og:image" content="${escapeHtml(config.frontendUrl)}/og-image.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />`;
};

const sendPage = (describe) => async (req, res, next) => {
  try {
    const page = await loadPage();

    let preview = null;
    try {
      preview = await describe(req.params.token);
    } catch (error) {
      // The page still works without its own preview
      console.error('Failed to load link preview:', error);
    }

    // The policy set for API responses would block the page's fonts and scripts
    res.removeHeader('Content-Security-Policy');
    res.set('Cache-Control', 'no-cache');
    res.type('html').send(
      preview
        ? page.replace(PREVIEW_BLOCK, () => renderPreview({ ...preview, path: req.originalUrl.split('?')[0] }))
        : page
    );
  } catch (error) {
    next(error);
  }
};

router.get('/s/:token', sendPage(async (token) => {
  const story = await findPublicStory(token);
  return story && {
    title: story.title || 'A One Word Story',
    description: shorten(story.text, 200),
  };
}));

router.get('/join/:token', sendPage(async (token) => {
  const invite = await findInvite(token);
  return invite && {
    title: `${invite.creatorUsername || 'A friend'} invited you to write a story`,
    description: `${invite.title ? `Join "${invite.title}" and` : 'Join in and'} take turns adding one word at a time.`,
  };
}));

export default router;
