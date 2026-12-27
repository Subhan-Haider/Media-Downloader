export const notificationGroups = [
  { group: 'Downloads', events: [
    { event: 'queued', label: 'Download Queued' },
    { event: 'started', label: 'Download Started' },
    { event: 'completed', label: 'Download completed' },
    { event: 'error', label: 'Download failed' },
    { event: 'cancelled', label: 'Download Cancelled' },
  ] },
  { group: 'Platforms', events: [
    { event: 'youtube_queued', label: 'YouTube' },
    { event: 'instagram_queued', label: 'Instagram' },
    { event: 'twitter_queued', label: 'Twitter / X' },
    { event: 'reddit_queued', label: 'Reddit' },
    { event: 'soundcloud_queued', label: 'SoundCloud' },
    { event: 'facebook_queued', label: 'Facebook' },
    { event: 'tubitv_queued', label: 'Tubi TV' },
    { event: 'direct_image_queued', label: 'Direct Image' },
  ] },
  { group: 'Processing', events: [
    { event: 'url_lookup', label: 'URL Lookup' },
    { event: 'playlist_detected', label: 'Playlist Detected' },
    { event: 'audio_conversion', label: 'Audio Conversion' },
    { event: 'subtitles_embedded', label: 'Subtitles Embedded' },
    { event: 'rate_limit_error', label: 'Rate Limit Hit' },
    { event: 'browser_auth_used', label: 'Browser Auth Used' },
  ] },
  { group: 'Shared links', events: [
    { event: 'share_visit', label: 'Share Page Visited' },
    { event: 'file_download', label: 'File Downloaded' },
    { event: 'media_streamed', label: 'Media Played' },
    { event: 'media_not_found', label: 'Dead Link Visited' },
  ] },
  { group: 'Library', events: [
    { event: 'file_deleted', label: 'File Deleted' },
    { event: 'library_cleared', label: 'Library Cleared' },
    { event: 'large_file', label: 'Large File (>100MB)' },
  ] },
  { group: 'System', events: [
    { event: 'settings_changed', label: 'Settings Changed' },
  ] },
];

export const notificationEvents = notificationGroups.flatMap(group => group.events.map(item => item.event));
