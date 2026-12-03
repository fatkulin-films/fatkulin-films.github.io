export const platforms = {
  youtube: 'YouTube',
  vk: 'VK Видео',
  rutube: 'RUTUBE',
  file: 'Локальное видео',
  direct: 'Прямая ссылка',
};

const youtubeId = /^[a-zA-Z0-9_-]{11}$/;
const vkId = /^(-?\d+)_(\d+)$/;
const rutubeId = /^[a-f\d]{32}$/i;

export function httpsUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch {
    return null;
  }
  return null;
}

export function videoSource(value) {
  const raw = String(value ?? '').trim();
  if (/^videos\/[a-z\d][a-z\d._-]*\.mp4$/i.test(raw)) {
    return { platform: 'file', kind: 'video', src: raw, original: raw };
  }

  // Accept a provider's iframe snippet as well as a plain URL. Never render its HTML.
  const iframe = raw.startsWith('<iframe') ? raw.match(/\ssrc\s*=\s*(["'])(.*?)\1/is) : null;
  const input = iframe ? iframe[2].replace(/&amp;|&#38;|&#x26;/gi, '&') : raw;
  const url = httpsUrl(input.startsWith('//') && iframe ? 'https:' + input : input);
  if (!url) return null;
  const host = url.hostname.replace(/^(www|m)\./, '');
  const parts = url.pathname.split('/').filter(Boolean);

  if (['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) {
    const id = host === 'youtu.be' ? parts[0]
      : parts[0] === 'watch' ? url.searchParams.get('v')
      : ['embed', 'shorts', 'live'].includes(parts[0]) ? parts[1] : '';
    if (!youtubeId.test(id ?? '')) return null;
    const params = new URLSearchParams({ autoplay: '0', playsinline: '1' });
    const time = url.searchParams.get('start') || url.searchParams.get('t');
    if (/^\d+s?$/.test(time ?? '')) params.set('start', time.replace(/s$/, ''));
    const original = parts[0] === 'embed' ? new URL('https://www.youtube.com/watch' + url.search + url.hash) : url;
    if (original !== url) original.searchParams.set('v', id);
    return {
      platform: 'youtube', kind: 'frame',
      src: 'https://www.youtube-nocookie.com/embed/' + id + '?' + params,
      original: original.href,
    };
  }

  if (['vk.com', 'vk.ru', 'vkvideo.ru'].includes(host)) {
    const official = url.pathname === '/video_ext.php';
    const zPath = url.searchParams.get('z') || '';
    const match = ('/' + parts.join('/') + '/' + zPath)
      .match(/\/(?:video|clip)(-?\d+_\d+)(?!\d)/);
    const id = official ? [url.searchParams.get('oid'), url.searchParams.get('id')].join('_') : match?.[1];
    const parsed = id?.match(vkId);
    if (!parsed) return null;
    const embed = new URL('/video_ext.php', 'https://' + host);
    embed.search = official ? url.search : new URLSearchParams({ oid: parsed[1], id: parsed[2] }).toString();
    embed.searchParams.set('autoplay', '0');
    return {
      platform: 'vk', kind: 'frame', src: embed.href,
      original: official ? 'https://' + host + '/video' + id : url.href,
    };
  }

  if (host === 'rutube.ru') {
    const official = parts[0] === 'play' && parts[1] === 'embed';
    const privateLink = parts[0] === 'video' && parts[1] === 'private';
    const id = official || privateLink ? parts[2] : ['video', 'shorts'].includes(parts[0]) ? parts[1] : '';
    if (!rutubeId.test(id ?? '')) return null;
    const embed = new URL('https://rutube.ru/play/embed/' + id + '/');
    embed.search = url.search;
    embed.searchParams.delete('autoPlay');
    embed.searchParams.delete('autostartmute');
    embed.searchParams.set('autoplay', 'false');
    const original = new URL('https://rutube.ru/video/' + (url.searchParams.has('p') ? 'private/' : '') + id + '/');
    if (url.searchParams.has('p')) original.searchParams.set('p', url.searchParams.get('p'));
    return { platform: 'rutube', kind: 'frame', src: embed.href, original: official ? original.href : url.href };
  }

  if (iframe) return null;
  return { platform: 'direct', kind: 'video', src: url.href, original: url.href };
}

export function projectSource({ url, embed, label }) {
  const source = videoSource(url);
  return embed
    ? { ...videoSource(embed), original: source.original, label }
    : { ...source, label };
}
