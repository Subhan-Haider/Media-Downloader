const COOKIE_HEADER = '# Netscape HTTP Cookie File';

export function inspectInstagramCookies(content: string, now = Date.now()) {
  const rows = content.replace(/^\uFEFF/, '').split(/\r?\n/);
  let sessionFound = false;
  for (const row of rows) {
    const [domain, , , , expires, name, value] = row.replace(/^#HttpOnly_/, '').split('\t');
    if (!/^\.?([a-z0-9-]+\.)*instagram\.com$/i.test(domain) || name !== 'sessionid' || !value?.trim()) continue;
    sessionFound = true;
    if (/^\d+$/.test(expires) && (Number(expires) === 0 || Number(expires) * 1000 > now)) {
      const normalized = rows.join('\n').trim();
      return {
        content: `${/^# (?:Netscape HTTP|HTTP) Cookie File\b/.test(normalized) ? '' : `${COOKIE_HEADER}\n`}${normalized}\n`,
      };
    }
  }
  return {
    error: sessionFound
      ? 'The Instagram session cookie has expired or has an invalid expiry. Sign in to Instagram and export a fresh cookies.txt file.'
      : 'This file has no Instagram session cookie. Export a Netscape cookies.txt file while signed in to Instagram.',
  };
}
