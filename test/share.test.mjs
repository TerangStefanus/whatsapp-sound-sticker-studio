import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recognizeShare } from '../public/share.mjs'

test('finds supported video links within Android share text', () => {
  assert.equal(recognizeShare('Tonton https://youtube.com/shorts/L6FfPEcJMHg?si=test)'), 'YouTube Shorts')
  assert.equal(recognizeShare('https://youtu.be/L6FfPEcJMHg'), 'YouTube')
  assert.equal(recognizeShare('https://m.youtube.com/watch?v=L6FfPEcJMHg'), 'YouTube')
  assert.equal(recognizeShare('https://vm.tiktok.com/Zexample/'), 'TikTok')
  assert.equal(recognizeShare('https://www.tiktok.com/@example/video/123456789'), 'TikTok')
})

test('ignores spoofed domains, credentials, invalid IDs and direct media links', () => {
  for (const text of ['https://youtube.com.evil.test/watch?v=L6FfPEcJMHg',
    'https://evil.test@youtube.com/watch?v=L6FfPEcJMHg', 'http://youtu.be/L6FfPEcJMHg',
    'https://www.youtube.com/shorts/invalid', 'https://example.test/video.mp4', 'https://www.tiktok.com/@example']) {
    assert.equal(recognizeShare(text), null)
  }
})
