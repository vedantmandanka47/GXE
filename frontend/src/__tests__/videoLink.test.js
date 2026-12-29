import { describe, expect, it } from 'vitest';
import { parseVideoLink } from '../lib/videoLink';

describe('Demo video links', () => {
  it.each([
    'https://www.youtube.com/watch?v=demo&t=30',
    'https://youtu.be/unlisted?si=123',
    'https://drive.google.com/file/d/demo/view?usp=sharing',
    'https://video.example.test:8443/demo%20video#start',
    'HTTPS://example.test/clip'
  ])('shows the destination host for %s', link => {
    expect(parseVideoLink(link).host).toBe(new URL(link).host);
  });

  it.each([undefined, null, '', ' ', 'malformed', 'https://', 'https:///host',
    'https://bad host/demo', 'https://host:99999', 'https://user@host/demo',
    'http://example.test', 'javascript:alert(1)', 'data:video/mp4;base64,AAAA'
  ])('rejects %s', value => {
    expect(parseVideoLink(value)).toBeNull();
  });
});
