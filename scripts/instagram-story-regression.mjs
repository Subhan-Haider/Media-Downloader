// Run with node --test scripts/instagram-story-regression.mjs on Node 24.
import assert from 'node:assert/strict';
import test from 'node:test';
import { getPublicStory, instagramStoryUrl, matchingStoryPhoto, parsePublicStory, parseStoryHelperOutput, resolvePhotoRequest } from '../src/lib/instagram-story.ts';

const link = 'https://www.instagram.com/stories/sample/1234567891234567890/';
const image = 'https://scontent.cdninstagram.com/story.jpg?a=1&b=2';
const video = 'https://scontent.cdninstagram.com/clip.mp4';
const tags = `<meta property="og:url" content="${link}">
  <meta content="${image.replace('&', '&amp;')}" property="og:image">`;

test('reads the saved-session result among library notices and keeps errors private', () => {
  const output = JSON.stringify({ success: true, thumbnail: image, title: 'Test' });
  assert.equal(parseStoryHelperOutput(`Notice\r\n${output}\r\nDone\n`, false).thumbnail, image);
  assert.match(parseStoryHelperOutput('{"success":false,"error":"rate_limit"}', true).error, /limiting/);
  assert.ok(parseStoryHelperOutput(output, true).error);
  assert.doesNotMatch(parseStoryHelperOutput('secret value', true).error, /secret value/);
});

test('normalizes one Story link and discards tracking parameters', () => {
  assert.equal(instagramStoryUrl(new URL(link + '?igsh=test')), link);
  assert.equal(instagramStoryUrl(new URL(link.replace('sample', 'highlights'))), undefined);
  assert.equal(instagramStoryUrl(new URL(link.replace('instagram.com', 'example.org'))), undefined);
});

test('ordinary image requests and legacy retries use the public Story path', () => {
  const shared = link.slice(0, -1) + '?utm_source=ig_story_item_share';
  for (const type of ['image', 'story-photo']) {
    assert.deepEqual(resolvePhotoRequest(shared, type), { url: link, type: 'story-photo' });
  }
  assert.deepEqual(resolvePhotoRequest(shared, 'story-photo-session'), { url: link, type: 'story-photo-session' });
  assert.deepEqual(resolvePhotoRequest(shared, 'video'), { url: shared, type: 'video' });
  assert.deepEqual(resolvePhotoRequest(image, 'image'), { url: image, type: 'image' });
  assert.equal(resolvePhotoRequest(image, 'story-photo-session'), null);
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

test('only a public photo with the exact Story ID can be saved from a listing', () => {
  const id = '4054118686871867079';
  const encode = text => Buffer.from(text).toString('base64url');
  const wrap = source => 'https://cdn.storynavigation.com/?' + encode(source);
  const photo = new URL(image);
  photo.searchParams.set('ig_cache_key', encode(id) + '.2-ccb');
  photo.searchParams.set('efg', encode(JSON.stringify({ vencode_tag: 'STORY.regular_photo.C3' })));
  assert.equal(matchingStoryPhoto(wrap(photo.href), id), photo.href);
  assert.equal(matchingStoryPhoto(wrap(photo.href), '4054118686871867080'), undefined);
  assert.equal(matchingStoryPhoto(wrap(photo.href.replace('cdninstagram.com', 'example.org')), id), undefined);
  photo.searchParams.set('efg', encode(JSON.stringify({ vencode_tag: 'STORY.video_first_frame_thumbnail.C3' })));
  assert.equal(matchingStoryPhoto(wrap(photo.href), id), undefined);
});
