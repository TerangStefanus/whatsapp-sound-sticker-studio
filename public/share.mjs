const youtube = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'])
const tiktok = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'])
const tiktokShort = new Set(['vm.tiktok.com', 'vt.tiktok.com'])
const youtubeId = /^[\w-]{11}$/

export function recognizeShare(text) {
  for (const candidate of String(text ?? '').slice(0, 4096).matchAll(/https:\/\/[^\s<>"']+/gi)) {
    let url
    try { url = new URL(candidate[0].replace(/[),.!\]}]+$/, '')) } catch { continue }
    if (url.protocol !== 'https:' || url.username || url.password || url.port) continue
    const host = url.hostname
    const parts = url.pathname.split('/').filter(Boolean)
    if (host === 'youtu.be' && parts.length === 1 && youtubeId.test(parts[0])) return 'YouTube'
    if (youtube.has(host)) {
      if (parts.length === 2 && parts[0] === 'shorts' && youtubeId.test(parts[1])) return 'YouTube Shorts'
      if (parts.length === 1 && parts[0] === 'watch' && youtubeId.test(url.searchParams.get('v') ?? '')) return 'YouTube'
    }
    if (tiktokShort.has(host) && /^[a-z0-9_-]+$/i.test(parts[0] ?? '') && parts.length === 1) return 'TikTok'
    if (tiktok.has(host) && (/^\/@[\w.-]+\/video\/\d+\/?$/.test(url.pathname) ||
        /^\/t\/[\w-]+\/?$/.test(url.pathname))) return 'TikTok'
  }
  return null
}
