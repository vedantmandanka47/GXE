// Reject malformed input that URL would silently repair, such as https:///host.
export function parseVideoLink(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!/^https:\/\/[^/?#]/i.test(text) || /[\s\\\x00-\x1f\x7f]|%(?![\da-f]{2})/i.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.username || url.password || !url.hostname || /(^\.|\.\.)/.test(url.hostname)) return null;
    return url;
  } catch {
    return null;
  }
}
