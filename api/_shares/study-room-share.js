/**
 * GET /api/share?action=study-room&id=<roomId> (via /study-share/:roomId)
 * Returns HTML with Open Graph tags (thumbnail, logo, title, description)
 * for WhatsApp / social link previews, and redirects browsers to /study-together/:roomId.
 */
import { adminDb } from '../_lib/firebaseAdmin.js';

function esc(s) {
  return (s || '').toString()
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export default async function handler(req, res) {
  const host   = req.headers['x-forwarded-host'] || req.headers.host;
  const proto  = (req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const origin = `${proto}://${host}`;

  const parsedUrl = new URL(req.url, origin);
  let roomId = parsedUrl.searchParams.get('id') || '';
  if (!roomId && parsedUrl.pathname.startsWith('/study-share/')) {
    roomId = parsedUrl.pathname.replace('/study-share/', '').split('/')[0] || '';
  }

  let title = 'Study Room — 10th HI Portal';
  let description = 'Join this live collaborative study room with chat, YouTube & quizzes.';
  let thumbnailUrl = '';
  let logoUrl = '';
  let ownerName = '';

  try {
    if (roomId) {
      const snap = await adminDb().collection('studyRooms').doc(roomId).get();
      if (snap.exists) {
        const d = snap.data();
        if (d.name) title = d.name;
        if (d.description) description = d.description;
        if (d.thumbnailUrl) thumbnailUrl = d.thumbnailUrl;
        if (d.logoUrl) logoUrl = d.logoUrl;
        if (d.ownerName) ownerName = d.ownerName;
      }
    }
  } catch (err) {
    console.error('study-room-share:', err);
  }

  const fallbackOgImg = `${origin}/api/og-image?type=notice&title=${encodeURIComponent(title)}&lines=${encodeURIComponent(ownerName ? `Hosted by ${ownerName} · ${description.slice(0, 80)}` : description.slice(0, 100))}`;
  const ogImage = thumbnailUrl || logoUrl || fallbackOgImg;
  const appUrl = roomId ? `${origin}/study-together/${encodeURIComponent(roomId)}` : `${origin}/study-together`;
  const shareUrl = roomId ? `${origin}/study-share/${encodeURIComponent(roomId)}` : `${origin}/study-together`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${esc(title)} | 10th HI Portal</title>
<meta name="description" content="${esc(description)}"/>
${logoUrl ? `<link rel="icon" href="${esc(logoUrl)}"/>\n<meta property="og:logo" content="${esc(logoUrl)}"/>` : ''}
<meta property="og:type" content="website"/>
<meta property="og:site_name" content="10th HI Portal"/>
<meta property="og:title" content="${esc(title)}"/>
<meta property="og:description" content="${esc(description)}"/>
<meta property="og:image" content="${esc(ogImage)}"/>
<meta property="og:image:width" content="1200"/>
<meta property="og:image:height" content="630"/>
<meta property="og:url" content="${esc(shareUrl)}"/>
<meta name="twitter:card" content="summary_large_image"/>
<meta name="twitter:title" content="${esc(title)}"/>
<meta name="twitter:description" content="${esc(description)}"/>
<meta name="twitter:image" content="${esc(ogImage)}"/>
<meta http-equiv="refresh" content="0; url=${esc(appUrl)}"/>
<script>window.location.replace(${JSON.stringify(appUrl)});</script>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;}a{color:#8b5cf6;}</style>
</head>
<body><p>Opening Study Room… <a href="${esc(appUrl)}">Tap here if not redirected</a></p></body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=120');
  res.status(200).send(html);
}
