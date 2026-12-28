// A live view of calls, for the demo video: what the caller said, what the operator
// said, and which story was connected. Opened at /live?key=ADMIN_KEY.

export function livePage(key) {
  const safeKey = encodeURIComponent(key || '');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Humsafar · Switchboard</title>
<style>
  :root { --bg:#14110f; --panel:#1f1a16; --ink:#f3e9dc; --dim:#a8998a; --brass:#d4a64a; --caller:#2b3a35; --op:#3a2c22; --alert:#b4452f; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.5 Georgia, 'Times New Roman', serif; }
  header { padding:20px 28px; border-bottom:1px solid #3a322b; display:flex; align-items:baseline; gap:16px; }
  h1 { margin:0; font-size:28px; letter-spacing:.04em; color:var(--brass); }
  header span { color:var(--dim); font-style:italic; }
  #lamp { width:12px; height:12px; border-radius:50%; background:#4a4038; display:inline-block; margin-left:auto; }
  #lamp.on { background:var(--brass); box-shadow:0 0 12px var(--brass); }
  main { max-width:860px; margin:0 auto; padding:24px; display:flex; flex-direction:column; gap:12px; }
  .row { display:flex; } .row.caller { justify-content:flex-start; } .row.operator { justify-content:flex-end; }
  .bubble { max-width:75%; padding:12px 16px; border-radius:14px; }
  .caller .bubble { background:var(--caller); border-bottom-left-radius:4px; }
  .operator .bubble { background:var(--op); border-bottom-right-radius:4px; }
  .who { font:12px/1 system-ui, sans-serif; letter-spacing:.08em; text-transform:uppercase; color:var(--dim); margin-bottom:6px; }
  .story { align-self:center; text-align:center; border:1px solid var(--brass); border-radius:10px; padding:14px 22px; background:var(--panel); }
  .story b { color:var(--brass); font-size:18px; }
  .note { align-self:center; color:var(--dim); font:13px system-ui, sans-serif; }
  .safety { align-self:stretch; background:var(--alert); border-radius:10px; padding:12px 16px; font:15px system-ui, sans-serif; }
  .empty { color:var(--dim); text-align:center; margin-top:80px; font-style:italic; }
</style>
</head>
<body>
<header><h1>Humsafar</h1><span>night switchboard</span><i id="lamp" title="call in progress"></i></header>
<main id="feed"><p class="empty" id="empty">Waiting for a call…</p></main>
<script>
  const feed = document.getElementById('feed');
  const lamp = document.getElementById('lamp');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function add(html) {
    document.getElementById('empty')?.remove();
    feed.insertAdjacentHTML('beforeend', html);
    window.scrollTo(0, document.body.scrollHeight);
  }
  const src = new EventSource('/events?key=${safeKey}');
  src.onmessage = (m) => {
    const e = JSON.parse(m.data);
    if (e.kind === 'forget') {feed.replaceChildren();return;}
    if (e.kind === 'call-start') { lamp.classList.add('on'); add('<div class="note">— line connected —</div>'); }
    if (e.kind === 'call-end') { lamp.classList.remove('on'); add('<div class="note">— line closed —</div>'); }
    if (e.kind === 'caller') add('<div class="row caller"><div class="bubble"><div class="who">Caller</div>' + esc(e.text) + '</div></div>');
    if (e.kind === 'operator') add('<div class="row operator"><div class="bubble"><div class="who">Operator</div>' + esc(e.text) + '</div></div>');
    if (e.kind === 'story') add('<div class="story"><div class="who">Connecting a voice</div><b>' + esc(e.title) + '</b><div class="who" style="margin-top:6px">' + esc(e.id) + (e.hasAudio ? ' · recording' : ' · read by AI (no recording yet)') + '</div></div>');
    if (e.kind === 'scene') add('<div class="story"><div class="who">' + (e.scene === 'otherSide' ? 'The other side · ' + esc(e.perspective) : 'A little later') + '</div><b>' + esc(e.title) + '</b></div>');
    if (e.kind === 'safety') add('<div class="safety">Safety mode: stories paused, helpline given.</div>');
    if (e.kind === 'decision' && e.ms) add('<div class="note">AI decided "' + esc(e.action) + '" in ' + e.ms + ' ms</div>');
    if (e.kind === 'contribution') add('<div class="note">— new story recorded, waiting for review —</div>');
  };
</script>
</body>
</html>`;
}
