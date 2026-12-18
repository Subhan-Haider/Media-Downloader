// Run with node --test scripts/instagram-story-regression.mjs on Node 24.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicStory, instagramStoryUrl, parsePublicStory } from '../src/lib/instagram-story.ts';

const link = 'https://www.instagram.com/stories/sample/1234567891234567890/';
const image = 'https://scontent.cdninstagram.com/story.jpg?a=1&b=2';
const video = 'https://scontent.cdninstagram.com/clip.mp4';
const tags = `<meta property="og:url" content="${link}">
  <meta content="${image.replace('&', '&amp;')}" property="og:image">`;

test('normalizes one Story link and discards tracking parameters', () => {
  assert.equal(instagramStoryUrl(new URL(link + '?igsh=test')), link);
  assert.equal(instagramStoryUrl(new URL(link.replace('sample', 'highlights'))), undefined);
  assert.equal(instagramStoryUrl(new URL(link.replace('instagram.com', 'example.org'))), undefined);
});

test('preserves large numeric Story IDs and ignores other items', () => {
  const page = `<script type="application/json">{"items":[
    {"pk":1234567891234567890,"video_versions":[{"url":"${video}"}]},
    {"pk":1234567891234567891,"display_url":"${image}"}
  ]}</script>`;
  assert.equal(parsePublicStory(page, link).video, video);
  assert.equal(parsePublicStory(page.replace('7890', '7892'), link), undefined);
});

test('rejects profile cards, avatars and unrelated URLs', () => {
  assert.equal(parsePublicStory(tags, link).thumbnail, image);
  for (const page of [
    tags + '<meta property="og:type" content="profile">',
    tags.replace('story.jpg', 't51.82787-19/avatar.jpg'),
    tags.replace('cdninstagram.com', 'example.org'),
    tags.replace('7890', '7891'),
  ]) assert.equal(parsePublicStory(page, link), undefined);
});

test('requests public HTML without a session and stops at login', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response('<title>Login</title>' + tags));
  assert.ok((await getPublicStory(link)).error);
  const options = fetch.mock.calls[0].arguments[1];
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'manual');
  assert.equal(new Headers(options.headers).has('cookie'), false);
});
