{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }, del(k) { try { localStorage.removeItem(k); } catch {} } };
const TYPES = { foto: 'Foto', anime: 'Anime', lineart: 'Lineart' };

/* ---------- Koleksi (IndexedDB) ---------- */
const idb = new Promise((ok, no) => {
  const r = indexedDB.open('jiplak', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('img', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
idb.catch(() => {});
const tx = async (mode, fn) => { const db = await idb; return new Promise((ok, no) => { const t = db.transaction('img', mode), q = fn(t.objectStore('img')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };
let items = [], filter = 'Semua';
let sampleFav = store.get('j:samplefav') || [];
const all = () => [...items, ...SAMPLES.map(s => ({ ...s, fav: sampleFav.includes(s.id) }))];

const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('gambar')); i.src = src; });
const toBlob = (c, t, q) => new Promise(ok => c.toBlob(ok, t, q));
function shrink(img, max) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.max(1, img.naturalWidth * k | 0); c.height = Math.max(1, img.naturalHeight * k | 0);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
async function addFiles(files) {
  const fresh = []; let bad = 0, full = false;
  for (const f of files) {
    const url = URL.createObjectURL(f);
    try {
      const img = await loadImg(url), g = Engine.guess(Engine.prepare(img));
      const it = { id: 'g' + Date.now() + Math.random().toString(36).slice(2, 7), name: f.name.replace(/\.[^.]+$/, '') || 'Gambar', type: g.type, invert: g.invert, fav: false, at: Date.now(),
        blob: await toBlob(shrink(img, 2000), 'image/jpeg', .92), thumb: shrink(img, 360).toDataURL('image/jpeg', .8) };
      try { await tx('readwrite', s => s.put(it)); } catch { full = true; }
      items.unshift(it); fresh.push(it);
    } catch { bad++; }
    URL.revokeObjectURL(url);
  }
  navigator.storage?.persist?.().catch(() => {});
  filter = 'Semua'; $('q').value = ''; renderLib();
  if (bad) ask(`<b>${bad} gambar tidak bisa dibuka</b><span>Coba simpan ulang sebagai JPG atau PNG.</span><button>Mengerti</button>`);
  else if (full) ask('<b>Tidak bisa disimpan</b><span>Penyimpanan browser penuh atau mode penyamaran aktif. Gambarnya bisa dipakai sekarang, tapi hilang setelah halaman ditutup.</span><button>Mengerti</button>');
  else if (fresh.length === 1) openDraw(fresh[0]);
}
const I = { star: '<svg class="i" viewBox="0 0 24 24"><path d="m12 3 2.8 5.8 6.2.9-4.500 4.400 1.100 6.300L12 17.400 6.400 20.400l1.100-6.300L3 9.700l6.200-.9z"/></svg>', more: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.500"/></svg>' };
const ICO = { tampil: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', posisi: 'M12 3v18M3 12h18M9.500 5.500 12 3l2.500 2.500M9.500 18.500 12 21l2.500-2.500M5.500 9.500 3 12l2.500 2.500M18.500 9.500 21 12l-2.500 2.500', grid: 'M4 4h16v16H4zM12 4v16M4 12h16', layar: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', kunci: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3' };
const ico = k => `<svg class="i" viewBox="0 0 24 24"><path d="${ICO[k]}"/></svg>`;
function renderLib() {
  const F = ['Semua', 'Favorit', ...Object.values(TYPES), 'Contoh'], q = $('q').value.trim().toLowerCase();
  $('chips').innerHTML = F.map(f => `<button data-f="${f}" aria-pressed="${f === filter}">${f}</button>`).join('');
  const L = all().filter(i => (filter === 'Semua' || (filter === 'Favorit' ? i.fav : filter === 'Contoh' ? i.sample : TYPES[i.type] === filter)) && i.name.toLowerCase().includes(q));
  $('grid').innerHTML = L.map(i => `<div class="item"><button class="open" data-open="${i.id}" aria-label="Gambar ${esc(i.name)}"><img alt="" loading="lazy" src="${i.thumb || i.src}"></button>
    <div class="cap"><span>${esc(i.name)}</span><button class="fav" data-fav="${i.id}" aria-pressed="${!!i.fav}" aria-label="Favorit">${I.star}</button>${i.sample ? '' : `<button data-more="${i.id}" aria-label="Ubah atau hapus">${I.more}</button>`}</div></div>`).join('')
    || `<p class="empty">${q ? 'Tidak ada gambar dengan nama itu.' : filter === 'Favorit' ? 'Belum ada favorit. Tekan bintang di bawah gambar.' : 'Belum ada gambar di sini. Tekan Tambah gambar.'}</p>`;
  const last = store.get('j:last'); $('resume').hidden = !all().some(i => i.id === last);
}
function ask(html, done) {
  const d = $('dlg'), f = d.querySelector('form'); f.innerHTML = html;
  d.onclose = () => done?.(d.returnValue, new FormData(f)); d.returnValue = ''; d.showModal();
}
$('grid').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  const { open, fav, more } = b.dataset;
  if (open) return openDraw(all().find(i => i.id === open));
  if (fav) {
    const it = items.find(i => i.id === fav);
    if (it) { it.fav = !it.fav; tx('readwrite', s => s.put(it)).catch(() => {}); }
    else { sampleFav = sampleFav.includes(fav) ? sampleFav.filter(x => x !== fav) : [...sampleFav, fav]; store.set('j:samplefav', sampleFav); }
    return renderLib();
  }
  const it = items.find(i => i.id === more); if (!it) return;
  ask(`<label>Nama<input name="name" value="${esc(it.name)}" maxlength="60"></label>
    <label>Jenis<select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}"${k === it.type ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
    <button class="main" value="save">Simpan</button><button class="del" value="del">Hapus dari koleksi</button><button value="">Batal</button>`, (v, fd) => {
    if (v === 'save') {
      it.name = String(fd.get('name')).trim() || it.name;
      if (it.type !== fd.get('type')) { it.type = fd.get('type'); const s = store.get('j:' + it.id); if (s) store.set('j:' + it.id, { ...s, ...preset(it.type) }); }
      tx('readwrite', s => s.put(it)).catch(() => {}); renderLib();
    }
    if (v === 'del') ask(`<b>Hapus "${esc(it.name)}"?</b><span>Gambar ini hilang dari koleksi. File asli di galeri tidak ikut terhapus.</span><button class="del" value="yes">Hapus</button><button value="">Batal</button>`, y => {
      if (y !== 'yes') return;
      items = items.filter(i => i !== it); store.del('j:' + it.id); tx('readwrite', s => s.delete(it.id)).catch(() => {}); renderLib();
    });
  });
};
$('chips').onclick = e => { if (e.target.dataset.f) { filter = e.target.dataset.f; renderLib(); } };
$('q').oninput = renderLib;
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); };

/* ---------- Keadaan layar gambar ---------- */
const PAPER = { A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148], F4: [215, 330], 'Buku gambar A4+': [250, 350], Persegi: [200, 200] };
const MM = 4; // 1 mm kertas = 4 px kertas
const preset = t => ({ foto: { type: 'foto', detail: 55, thick: 2 }, anime: { type: 'anime', detail: 45, thick: 2 }, lineart: { type: 'lineart', detail: 55, thick: 2 } })[t];
let S, item, P, maps, src, tab = 'tampil', undo = [], locked = false, tapping = null, stream = null, frozen = false, blink = 0, blinkOff = false, holding = false, wake = null;
let view = { z: 1, x: 0, y: 0 }, H = null, opening = 0;
let z0 = 1, cy0 = 0; // skala & titik tengah supaya kamera selalu tampil utuh di atas panel
const stage = $('stage');
const vw = () => stage.clientWidth, vh = () => stage.clientHeight;
const mid0 = () => [vw() / 2, cy0 || vh() / 2];
function layout() {
  if (!S) return;
  const T = locked ? 0 : $('top').offsetHeight, B = $('bottom').offsetHeight, vis = Math.max(120, vh() - T - B), v = $('cam');
  let need = stream && v.videoWidth ? Math.min(vh(), vw() * v.videoHeight / v.videoWidth) : vh() * (S.quad ? .9 : .62);
  const pts = S.grid === 'shift' ? S.cellq || autoCell() : S.pos === 'paper' ? S.quad : [];
  need = Math.max(need, ...pts.map(p => 2 * Math.abs(p[1]) + 40));
  z0 = Math.min(1, vis / need); cy0 = T + vis / 2; drawT();
}
const sheet = () => { const [a, b] = PAPER[S.size]; return S.land ? [b * MM, a * MM] : [a * MM, b * MM]; };
const inPaper = () => S.grid === 'shift' || S.pos === 'paper';
const place = () => inPaper() ? S.paper : S.free;
const count = () => S.grid === 'off' ? 1 : S.cols * S.rows;
const stages = () => !S.staged || S.mode === 'orig' ? 1 : S.mode === 'line' ? 3 : S.levels - 1;
const cellNow = () => S.step % count();
const stageNow = () => stages() > 1 ? Math.floor(S.step / count()) + 1 : 0;

function fit(W, Ht, m) { const k = Math.min(W * m / P.w, Ht * m / P.h); return { x: 0, y: 0, w: Math.round(P.w * k), h: Math.round(P.h * k), r: 0 }; }
function fresh(it) {
  return { mode: 'line', ...preset(it.type), color: '#e5262b', op: 85, contrast: 100, nowhite: true, invert: !!it.invert, levels: 4, flip: false,
    pos: 'free', free: fit(vw(), vh() - 330, .9), paper: null, keep: true, size: 'A4', land: P.w > P.h * 1.15, quad: null, grid: 'off', cols: 2, rows: 3, cellq: null, step: 0, staged: false, blink: 600 };
}
async function openDraw(it) {
  if (!it) return;
  const me = ++opening; let img, url;
  try { url = it.blob ? URL.createObjectURL(it.blob) : it.src; img = await loadImg(url); } catch { return ask('<b>Gambar tidak bisa dibuka</b><button>Mengerti</button>'); }
  finally { if (it.blob) URL.revokeObjectURL(url); }
  if (me !== opening) return;
  item = it; P = Engine.prepare(img);
  $('home').hidden = true; $('draw').hidden = false; $('title').textContent = it.name;
  S = { ...fresh(it), ...store.get('j:' + it.id) };
  if (!S.paper) S.paper = fit(...sheet(), .92);
  undo = []; view = { z: 1, x: 0, y: 0 }; frozen = false; tapping = null; stopBlink(); setLock(false); say('');
  store.set('j:last', it.id); if (location.hash !== '#gambar') location.hash = 'gambar';
  tab = 'tampil'; $('frozen').hidden = true; syncCam(); analyse(); panel();
}
function closeDraw() { stopCam(); stopBlink(); setLock(false); tapping = null; S = null; $('draw').hidden = true; $('home').hidden = false; renderLib(); }
addEventListener('hashchange', () => {
  if (location.hash !== '#gambar' && !$('draw').hidden) { if (locked) location.hash = 'gambar'; else closeDraw(); }
  else if (location.hash === '#gambar' && $('draw').hidden) history.replaceState(null, '', location.pathname);
});

let saveT; const save = () => { clearTimeout(saveT); const id = item.id, s = S; saveT = setTimeout(() => store.set('j:' + id, s), 250); };
let markT = 0;
function mark() { const n = Date.now(); if (n - markT > 700) { undo.push(JSON.stringify(S)); if (undo.length > 40) undo.shift(); $('undo').disabled = false; } markT = n; }

/* ---------- Menggambar lapisan ---------- */
let anT; function analyse(wait) { clearTimeout(anT); if (wait) { anT = setTimeout(analyse, 70); return; } if (!S) return; maps = Engine.analyse(P, S); paint(); }
function paint() { src = Engine.paint(P, maps, S, stageNow()); render(); }

function drawSheet(g) { // gambar di bidang kertas, titik nol di tengah
  const p = S.paper; g.save(); g.translate(p.x, p.y); g.rotate(p.r * Math.PI / 180); if (S.flip) g.scale(-1, 1); g.drawImage(src, -p.w / 2, -p.h / 2, p.w, p.h); g.restore();
}
function render() {
  if (!S || !src) return;
  const c = $('pic'), l = $('lines'), g = c.getContext('2d'), q = l.getContext('2d');
  let from, to, W, Ht, box = null, k = 1;
  if (S.grid === 'shift') {
    const [sw, sh] = sheet(), cw = sw / S.cols, ch = sh / S.rows, i = cellNow(), m = .1 * Math.min(cw, ch);
    k = 1300 / Math.max(cw, ch); W = (cw + 2 * m) * k; Ht = (ch + 2 * m) * k;
    size(c, W, Ht); g.scale(k, k); g.translate(m + sw / 2 - (i % S.cols) * cw, m + sh / 2 - Math.floor(i / S.cols) * ch); drawSheet(g);
    from = [[m, m], [m + cw, m], [m + cw, m + ch], [m, m + ch]].map(a => a.map(v => v * k)); to = S.cellq || autoCell();
    size(l, W, Ht); q.strokeStyle = '#1668ff'; q.lineWidth = 5; q.strokeRect(m * k, m * k, cw * k, ch * k);
  } else {
    if (S.pos === 'paper') {
      const [sw, sh] = sheet(); k = 1700 / Math.max(sw, sh); W = sw * k; Ht = sh * k;
      size(c, W, Ht); g.scale(k, k); g.translate(sw / 2, sh / 2); drawSheet(g); to = S.quad;
    } else {
      W = src.width; Ht = src.height; size(c, W, Ht); if (S.flip) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(src, 0, 0); to = rectPts(S.free);
    }
    from = [[0, 0], [W, 0], [W, Ht], [0, Ht]];
    size(l, W, Ht);
    const lw = Math.max(W, Ht) / 420; q.lineWidth = lw; q.strokeStyle = '#1668ff';
    if (S.pos === 'paper' && !locked) q.strokeRect(lw / 2, lw / 2, W - lw, Ht - lw);
    if (S.grid === 'stay') {
      const cw = W / S.cols, ch = Ht / S.rows, i = cellNow(); box = [(i % S.cols) * cw, Math.floor(i / S.cols) * ch, cw, ch];
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.8)';
      g.beginPath(); g.rect(0, 0, W, Ht); g.rect(...box); g.fill('evenodd');
      q.globalAlpha = .45; q.beginPath();
      for (let a = 1; a < S.cols; a++) { q.moveTo(a * cw, 0); q.lineTo(a * cw, Ht); }
      for (let a = 1; a < S.rows; a++) { q.moveTo(0, a * ch); q.lineTo(W, a * ch); }
      q.stroke(); q.globalAlpha = 1; q.lineWidth = lw * 1.8; q.strokeRect(...box);
    }
  }
  H = Engine.homography(from, to); drawT();
  c.style.opacity = S.op / 100; const was = $('stepper').hidden; stepper(); if (was !== $('stepper').hidden) layout();
}
const size = (c, w, h) => { c.width = Math.round(w); c.height = Math.round(h); };
// Geser/cubit di mode bebas cukup ubah transform
function moveOnly() {
  if (inPaper()) return render();
  const W = $('pic').width, Ht = $('pic').height; H = Engine.homography([[0, 0], [W, 0], [W, Ht], [0, Ht]], rectPts(S.free)); drawT();
}
function drawT() {
  if (H) $('pic').style.transform = $('lines').style.transform = Engine.css(H);
  $('world').style.transform = `translate(${view.x}px,${view.y + mid0()[1] - vh() / 2}px) scale(${view.z * z0})`; dots();
}
function rectPts(p) { const a = p.r * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [p.x + x * p.w / 2 * c - y * p.h / 2 * s, p.y + x * p.w / 2 * s + y * p.h / 2 * c]); }
function autoCell() { const [a, b] = sheet(), w = a / S.cols, h = b / S.rows, k = Math.min(vw() * .8 / w, (vh() - 300) * .85 / h); return rectPts({ x: 0, y: -40, w: w * k, h: h * k, r: 0 }); }

/* ---------- Titik sudut, tap, kaca pembesar ---------- */
const toScreen = ([x, y]) => [x * view.z * z0 + view.x + mid0()[0], y * view.z * z0 + view.y + mid0()[1]];
const toWorld = (x, y) => [(x - mid0()[0] - view.x) / view.z / z0, (y - mid0()[1] - view.y) / view.z / z0];
const quadKey = () => S.grid === 'shift' ? 'cellq' : 'quad';
function dots() {
  const pts = tapping || (!locked && S && (S.grid === 'shift' ? tab === 'grid' && (S.cellq || autoCell()) : tab === 'posisi' && S.pos === 'paper' && S.quad)) || [];
  const d = $('dots'); while (d.children.length > pts.length) d.lastChild.remove(); while (d.children.length < pts.length) d.append(document.createElement('i'));
  pts.forEach((p, i) => { const [x, y] = toScreen(p); d.children[i].style.cssText = `left:${x}px;top:${y}px`; d.children[i].dataset.i = i; });
}
function loupe(x, y) {
  const c = $('loupe'), g = c.getContext('2d'), v = frozen ? $('frozen') : $('cam'), w = frozen ? v.width : v.videoWidth, h = frozen ? v.height : v.videoHeight;
  c.hidden = false; c.classList.toggle('r', x < vw() / 2);
  g.fillStyle = stream || frozen ? '#000' : '#f7f7f4'; g.fillRect(0, 0, 260, 260);
  if (w) { const k = Math.min(vw() / w, vh() / h), [a, b] = toWorld(x, y), z = 6 * view.z * z0; g.drawImage(v, 130 - (a + w * k / 2) * z, 130 - (b + h * k / 2) * z, w * k * z, h * k * z); }
  for (const [col, lw] of [['#000', 5], ['#ff5a1f', 2]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(130, 60); g.lineTo(130, 200); g.moveTo(60, 130); g.lineTo(200, 130); g.stroke(); }
}
function order(p) { // urut: kiri atas, kanan atas, kanan bawah, kiri bawah
  const cx = p.reduce((a, b) => a + b[0], 0) / 4, cy = p.reduce((a, b) => a + b[1], 0) / 4;
  const s = [...p].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let m = 0; s.forEach((q, i) => { if (q[0] + q[1] < s[m][0] + s[m][1]) m = i; }); return [...s.slice(m), ...s.slice(0, m)];
}
const convex = p => p.every((a, i) => { const b = p[(i + 1) % 4], c = p[(i + 2) % 4]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 200; });
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const tapMsg = () => say(`Tap sudut ${S.grid === 'shift' ? 'kotak' : 'kertas'} ke-${tapping.length + 1} dari 4. Tahan dan geser untuk memperbesar.`, 0);
function startTap() { if (tapping) { tapping = null; say(''); dots(); return panel(); } tapping = []; dots(); panel(); tapMsg(); }
function endTap() {
  const q = order(tapping); tapping = null;
  if (!convex(q)) { dots(); panel(); return say('Titiknya belum membentuk kotak. Coba tap ulang di 4 sudut.'); }
  markT = 0; mark(); markT = 0; S[quadKey()] = q;
  if (S.grid !== 'shift') { S.pos = 'paper'; const land = dist(q[0], q[1]) > dist(q[1], q[2]) * 1.02; if (land !== S.land && S.size !== 'Persegi') { S.land = land; S.paper = fit(...sheet(), .92); } }
  say('Pas. Geser titik oranye kalau perlu dirapikan.'); render(); panel(); save();
}

/* ---------- Sentuhan ---------- */
const ptr = new Map(); let g0 = null, dot = null;
const pos = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const planeInv = () => { // layar -> bidang tempat angka posisi berlaku
  if (!inPaper()) return null; const [w, h] = sheet(); return Engine.homography(S.quad, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]);
};
function begin() {
  if (!ptr.size) { g0 = null; return; }
  g0 = { p: [...ptr.values()].slice(0, 2).map(a => [...a]), v: { ...view }, inv: tab === 'layar' || S.grid === 'shift' ? null : planeInv(), pl: { ...place() }, q: S.grid === 'shift' ? (S.cellq || autoCell()) : null };
}
stage.onpointerdown = e => {
  if (locked || !S) return; stage.setPointerCapture(e.pointerId); const p = pos(e);
  if (tapping) { ptr.clear(); ptr.set(e.pointerId, p); loupe(...p); return; }
  if (e.target.dataset.i) { mark(); dot = +e.target.dataset.i; ptr.clear(); ptr.set(e.pointerId, p); loupe(...p); return; }
  ptr.set(e.pointerId, p); if (tab !== 'layar') mark(); begin();
};
let raf = 0;
stage.onpointermove = e => { if (!ptr.has(e.pointerId)) return; ptr.set(e.pointerId, pos(e)); if (!raf) raf = requestAnimationFrame(() => { raf = 0; drag(); }); };
function drag() {
  if (!S || !ptr.size) return; const now = [...ptr.values()].slice(0, 2);
  if (tapping) return loupe(...now[0]);
  if (dot !== null) {
    const k = quadKey(), q = (S[k] || autoCell()).map(a => [...a]); q[dot] = toWorld(...now[0]);
    if (convex(q)) { S[k] = q; render(); } return loupe(...now[0]);
  }
  if (!g0 || g0.p.length !== now.length) return begin();
  const two = now.length === 2, mid = a => a.length === 2 ? [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] : a[0];
  if (tab === 'layar') {
    const a = mid(g0.p), b = mid(now), z = two ? clamp(g0.v.z * dist(...now) / dist(...g0.p), 1, 5) : g0.v.z, f = z / g0.v.z, [cx, cy] = mid0();
    view = { z, x: b[0] - cx - (a[0] - cx - g0.v.x) * f, y: b[1] - cy - (a[1] - cy - g0.v.y) * f }; bound(); drawT(); return sync();
  }
  const map = p => { const w = toWorld(...p); return g0.inv ? Engine.apply(g0.inv, w) : w; };
  const A = g0.p.map(map), B = now.map(map), a = mid(A), b = mid(B);
  let f = 1, t = 0; if (two) { f = dist(...B) / Math.max(1, dist(...A)); t = Math.atan2(B[1][1] - B[0][1], B[1][0] - B[0][0]) - Math.atan2(A[1][1] - A[0][1], A[1][0] - A[0][0]); }
  const tr = ([x, y]) => { const X = (x - a[0]) * f, Y = (y - a[1]) * f, c = Math.cos(t), s = Math.sin(t); return [b[0] + X * c - Y * s, b[1] + X * s + Y * c]; };
  if (g0.q) { S.cellq = g0.q.map(tr); render(); return; }
  const p = place(), o = g0.pl, [x, y] = tr([o.x, o.y]);
  p.x = Math.round(x); p.y = Math.round(y); if (two) { p.w = Math.max(20, Math.round(o.w * f)); p.h = Math.max(20, Math.round(o.h * f)); p.r = norm(Math.round((o.r + t * 180 / Math.PI) * 10) / 10); }
  moveOnly(); sync();
}
const norm = r => Math.round(((r + 180) % 360 + 360) % 360 * 10 - 1800) / 10;
function bound() { const X = vw() / 2 * view.z, Y = vh() / 2 * view.z; view.x = clamp(view.x, -X, X); view.y = clamp(view.y, -Y, Y); }
const up = e => {
  if (!ptr.has(e.pointerId)) return; const p = pos(e); ptr.delete(e.pointerId); $('loupe').hidden = true;
  if (tapping) { if (e.type === 'pointerup') { tapping.push(toWorld(...p)); dots(); if (tapping.length === 4) endTap(); else tapMsg(); } return; }
  dot = null; begin(); if (S) save();
};
stage.onpointerup = up; stage.onpointercancel = up;

/* ---------- Panel ---------- */
const nums = {};
const num = (id, label, min, max, step, unit, get, set, slide = true) => { nums[id] = { min, max, step, get, set };
  return `<div class="num${slide ? '' : ' half'}" data-n="${id}"><label for="n-${id}">${label}</label><button data-d="-1" aria-label="${label} kurang">−</button><div><input type="number" inputmode="decimal" id="n-${id}" min="${min}" max="${max}" step="${step}"><em>${unit}</em></div><button data-d="1" aria-label="${label} tambah">+</button>${slide ? `<input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}">` : ''}</div>`; };
const seg = (k, o) => `<div class="seg">${Object.entries(o).map(([v, t]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join('')}</div>`;
const tog = (k, t) => `<button data-tog="${k}" aria-pressed="${!!S[k]}">${t}</button>`;
const btn = (a, t, c = '') => `<button data-act="${a}" class="${c}">${t}</button>`;
const cm = v => (v / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 });
const sizeSel = () => `<select id="size" aria-label="Ukuran kertas">${Object.keys(PAPER).map(k => `<option${k === S.size ? ' selected' : ''}>${k}</option>`).join('')}</select>`;
const setP = (k, v) => { const p = place(); if (k === 'w' || k === 'h') { const f = v / p[k]; p[k] = v; if (S.keep) { const o = k === 'w' ? 'h' : 'w'; p[o] = Math.max(1, Math.round(p[o] * f)); } } else p[k] = v; moveOnly(); };

function panel() {
  if (!S) return; let h = '';
  for (const k in nums) delete nums[k];
  if (tapping) h = `<div class="btns">${btn('tap', 'Batal')}</div>`;
  else if (tab === 'tampil') {
    h = seg('mode', { line: 'Garis', orig: 'Gambar asli', shade: 'Arsiran' }) + num('op', 'Transparansi', 0, 100, 1, '%', () => 100 - S.op, v => { S.op = 100 - v; $('pic').style.opacity = S.op / 100; });
    if (S.mode === 'line') h += seg('type', TYPES) + num('detail', 'Detail garis', 0, 100, 1, '%', () => S.detail, v => { S.detail = v; analyse(1); }) + num('thick', 'Tebal garis', 1, 6, 1, 'px', () => S.thick, v => { S.thick = v; analyse(1); }, false);
    if (S.mode === 'shade') h += num('levels', 'Tingkat gelap', 3, 6, 1, '', () => S.levels, v => { S.levels = v; S.step = 0; analyse(1); }, false);
    if (S.mode !== 'orig') h += `<div class="sw">${[['#e5262b', 'Merah'], ['#1457ff', 'Biru'], ['#008a3e', 'Hijau'], ['#c800b4', 'Ungu'], ['#111111', 'Hitam']].map(([c, n]) => `<button data-c="${c}" style="background:${c}" aria-label="${n}" aria-pressed="${S.color === c}"></button>`).join('')}<input type="color" id="color" value="${S.color}" aria-label="Warna lain"></div>`;
    else h += num('contrast', 'Kontras', 50, 250, 5, '%', () => S.contrast, v => { S.contrast = v; analyse(1); }) + `<div class="btns">${tog('nowhite', 'Hapus putih')}</div>`;
    if (S.mode === 'line' && S.type === 'lineart') h += `<div class="btns">${tog('invert', 'Garisnya putih di latar gelap')}</div>`;
    if (S.mode !== 'orig') h += `<div class="btns">${tog('staged', S.mode === 'line' ? 'Bertahap: garis besar dulu' : 'Bertahap: arsiran tipis dulu')}</div>`;
  } else if (tab === 'posisi') {
    if (S.grid === 'shift') h = '<p class="tip">Angka ini mengatur letak gambar di kertas. Untuk memaskan kotak ke kertas, buka Grid.</p>';
    else h = `<div class="btns">${btn('tap', S.pos === 'paper' ? 'Tap ulang 4 sudut' : 'Tap 4 sudut kertas', 'main')}${sizeSel()}${S.pos === 'paper' ? btn('free', 'Lepas dari kertas') : ''}</div>`;
    const u = inPaper() ? sheet() : [vw(), vh()], M = Math.round(Math.max(...u));
    h += num('x', 'X (kanan kiri)', -M, M, 1, 'px', () => place().x, v => setP('x', v), false) + num('y', 'Y (atas bawah)', -M, M, 1, 'px', () => place().y, v => setP('y', v), false)
      + num('w', 'Lebar', 20, M * 3, 1, 'px', () => place().w, v => setP('w', v), false) + num('h', 'Tinggi', 20, M * 3, 1, 'px', () => place().h, v => setP('h', v), false)
      + num('r', 'Putar', -180, 180, .5, '°', () => place().r, v => setP('r', v))
      + '<p class="tip" id="cm"></p>' + `<div class="btns">${tog('keep', 'Kunci rasio')}${tog('flip', 'Cermin')}${btn('fit', 'Paskan di tengah')}</div>`;
  } else if (tab === 'grid') {
    h = seg('grid', { off: 'Tanpa grid', stay: 'Kertas diam', shift: 'Geser kertas' });
    if (S.grid !== 'off') {
      h += num('cols', 'Kolom', 1, 12, 1, '', () => S.cols, v => { S.cols = v; reGrid(); }, false) + num('rows', 'Baris', 1, 12, 1, '', () => S.rows, v => { S.rows = v; reGrid(); }, false);
      const [a, b] = sheet(), c = `${cm(a / MM / S.cols)} × ${cm(b / MM / S.rows)} cm`;
      if (S.grid === 'shift') h += `<p class="tip" id="gtip">Buat kotak ${c} di kertas pakai penggaris. Paskan satu kotak ke bingkai biru, atau tap 4 sudutnya. Setelah itu, tiap ganti kotak cukup geser kertasnya.</p><div class="btns">${btn('tap', 'Tap 4 sudut kotak', 'main')}${sizeSel()}${btn('turn', S.land ? 'Kertas mendatar' : 'Kertas tegak')}</div>`;
      else h += `<p class="tip" id="gtip">${S.pos === 'paper' ? `Tiap kotak ${c} di kertas. ` : ''}Tekan Berikutnya untuk pindah kotak. HP dan kertas tidak perlu digeser.</p>`;
    }
  } else if (tab === 'layar') {
    h = num('zoom', 'Zoom layar', 100, 500, 5, '%', () => Math.round(view.z * 100), v => { const f = v / 100 / view.z; view = { z: v / 100, x: view.x * f, y: view.y * f }; if (v === 100) view.x = view.y = 0; drawT(); })
      + num('blink', 'Jeda kedip', 200, 2000, 100, 'ms', () => S.blink, v => { S.blink = v; if (blink) startBlink(); }, false)
      + `<div class="btns"><button data-act="blink" aria-pressed="${!!blink}">Kedip otomatis</button>${stream || frozen ? `<button data-act="freeze" aria-pressed="${frozen}">${frozen ? 'Lepas foto' : 'Cek hasil (bekukan)'}</button>` : ''}${frozen ? btn('shot', 'Simpan foto') : ''}</div>`
      + (stream ? `<div class="btns">${lenses.length > 1 ? btn('lens', 'Ganti kamera') : ''}${caps.torch ? `<button data-act="torch" aria-pressed="${torch}">Senter</button>` : ''}${caps.zoom && caps.zoom.min < 1 ? `<button data-act="wide" aria-pressed="${wide}">Lebih lebar (${caps.zoom.min.toLocaleString('id-ID', { maximumFractionDigits: 1 })}x)</button>` : ''}</div>` : '')
      + '<p class="tip">Di tab ini, geser atau cubit layar untuk melihat bagian kecil. Posisi gambar di kertas tidak berubah.</p>';
  }
  $('panel').innerHTML = h;
  $('tabs').innerHTML = Object.entries({ tampil: 'Tampilan', posisi: 'Posisi', grid: 'Grid', layar: 'Layar' }).map(([k, t]) => `<button data-tab="${k}" aria-pressed="${tab === k}">${ico(k)}${t}</button>`).join('') + `<button class="lock" data-act="lock">${ico('kunci')}Kunci</button>`;
  $('undo').disabled = !undo.length; sync(); layout();
}
function sync(except) {
  for (const id in nums) { const el = $('n-' + id); if (!el) continue; const v = nums[id].get(); if (el !== except) el.value = v; const r = el.closest('.num').querySelector('[type=range]'); if (r) { if (r !== except) r.value = v; r.style.setProperty('--p', (v - r.min) / (r.max - r.min) * 100 + '%'); } }
  if ($('cm')) { const p = place(); $('cm').textContent = inPaper() ? `Di kertas ${S.size}: sekitar ${cm(p.w / MM)} × ${cm(p.h / MM)} cm.` : 'px di sini ukuran layar. Tap 4 sudut kertas supaya ukurannya mengikuti kertas.'; }
}
function reGrid() { S.step = 0; S.cellq = null; paint(); const [a, b] = sheet(), t = $('gtip'); if (t) t.textContent = t.textContent.replace(/[\d,]+ × [\d,]+ cm/, `${cm(a / MM / S.cols)} × ${cm(b / MM / S.rows)} cm`); }
function setNum(id, v, from) { const n = nums[id]; if (!n || !Number.isFinite(v)) return; mark(); n.set(Math.round(clamp(v, n.min, n.max) / n.step) * n.step); sync(from); save(); }

const pn = $('panel');
pn.addEventListener('input', e => {
  const w = e.target.closest('.num'); if (w && e.target.value !== '') { const v = +e.target.value, n = nums[w.dataset.n]; if (e.target.type === 'range' || (v >= n.min && v <= n.max)) setNum(w.dataset.n, v, e.target); }
  if (e.target.id === 'color') { mark(); S.color = e.target.value; paint(); save(); pn.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === S.color)); }
});
pn.addEventListener('change', e => {
  const w = e.target.closest('.num'); if (w) { if (e.target.value !== '') setNum(w.dataset.n, +e.target.value); else sync(); }
  if (e.target.id === 'size') { mark(); S.size = e.target.value; S.paper = fit(...sheet(), .92); S.cellq = null; render(); panel(); save(); }
});
pn.addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur?.(); });
let rep; const stopRep = () => { clearTimeout(rep); rep = 0; };
pn.addEventListener('pointerdown', e => { // tahan tombol +/- untuk terus bergerak
  const b = e.target.closest('[data-d]'); if (!b) return; const id = b.closest('.num').dataset.n; let wait = 380;
  const go = () => { const n = nums[id]; if (!n) return; setNum(id, n.get() + b.dataset.d * n.step); rep = setTimeout(go, wait); wait = 45; }; stopRep(); go();
});
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, stopRep);
pn.addEventListener('scroll', stopRep);
pn.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.d && !e.detail) { const id = b.closest('.num').dataset.n; setNum(id, nums[id].get() + d.d * nums[id].step); } // papan ketik
  if (d.set) { if (S[d.set] === d.v) return; mark(); S[d.set] = d.v; if (d.set === 'type') Object.assign(S, preset(d.v)); if (d.set === 'grid' || d.set === 'mode') S.step = 0; if (d.set === 'mode' && d.v === 'orig' && S.op > 60) S.op = 55; if (d.set === 'mode' && d.v === 'line' && S.op < 70) S.op = 85; analyse(); panel(); save(); }
  if (d.tog) { mark(); S[d.tog] = !S[d.tog]; if (d.tog === 'staged') S.step = 0; if (d.tog === 'keep' || d.tog === 'flip') render(); else analyse(); panel(); save(); }
  if (d.c) { mark(); S.color = d.c; paint(); panel(); save(); }
});
$('tabs').onclick = e => { const t = e.target.closest('button')?.dataset.tab; if (t) { tapping = null; say(''); tab = tab === t ? '' : t; panel(); } };

/* ---------- Langkah, kunci, kedip ---------- */
const STAGE = ['garis besar', 'detail sedang', 'detail halus'];
function stepper() {
  const n = count(), s = stages(), T = n * s; $('stepper').hidden = T < 2; if (T < 2) return; if (S.step >= T) S.step = T - 1;
  const a = []; if (n > 1) a.push(`Kotak ${cellNow() + 1}/${n}`); if (s > 1) a.push(S.mode === 'line' ? `Tahap ${stageNow()}: ${STAGE[stageNow() - 1]}` : `Arsiran ${stageNow()}/${s}`);
  $('stepText').textContent = a.join(' · '); $('stepper').firstElementChild.disabled = !S.step; $('stepper').firstElementChild.style.opacity = S.step ? 1 : .4;
  $('stepper').lastElementChild.textContent = S.step === T - 1 ? 'Selesai' : 'Berikutnya';
}
function step(d) {
  const T = count() * stages(); if (S.step + d >= T) return say('Sudah bagian terakhir. Buka kunci, lalu pakai "Cek hasil" di tab Layar.'); if (S.step + d < 0) return;
  const old = stageNow(); S.step += d; if (stageNow() !== old) paint(); else render(); save();
  if (S.grid === 'shift') say('Geser kertas sampai kotaknya pas dengan bingkai biru.');
}
function setLock(v) {
  locked = v; $('draw').classList.toggle('locked', v); $('locked').hidden = !v; $('top').hidden = v; $('card').hidden = v; ptr.clear(); dot = null; holding = false; showPic(); $('loupe').hidden = true;
  if (S) { render(); layout(); }
}
const showPic = () => $('pic').classList.toggle('off', holding || blinkOff);
function stopBlink() { clearInterval(blink); blink = 0; blinkOff = false; showPic(); }
function startBlink() { stopBlink(); blink = setInterval(() => { blinkOff = !blinkOff; showPic(); }, S.blink); }
$('hide').onpointerdown = e => { $('hide').setPointerCapture(e.pointerId); holding = true; showPic(); };
$('hide').onpointerup = $('hide').onpointercancel = () => { holding = false; showPic(); };
let unT; const uo = () => { clearTimeout(unT); $('unlock').classList.remove('on'); };
const unlockGo = () => { $('unlock').classList.add('on'); clearTimeout(unT); unT = setTimeout(() => { uo(); setLock(false); panel(); }, 1000); };
$('unlock').onpointerdown = e => { $('unlock').setPointerCapture(e.pointerId); unlockGo(); }; $('unlock').onpointerup = $('unlock').onpointercancel = uo;
$('unlock').onkeydown = e => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) unlockGo(); }; $('unlock').onkeyup = uo;
$('draw').oncontextmenu = e => e.preventDefault();

let sayT; function say(t, ms = 3200) { clearTimeout(sayT); $('msg').textContent = t; $('msg').hidden = !t; if (t && ms) sayT = setTimeout(() => $('msg').hidden = true, ms); }

/* ---------- Kamera ---------- */
let lenses = [], lens = null, caps = {}, torch = false, wide = false, camReq = 0;
async function startCam(id) {
  const me = ++camReq; killCam();
  if (!navigator.mediaDevices?.getUserMedia) return say('Kamera hanya bisa dipakai di alamat https lewat browser seperti Chrome atau Safari.', 6000);
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 1920 }, height: { ideal: 1440 } } });
    if (me !== camReq || !S) return st.getTracks().forEach(t => t.stop());
    stream = st; const t = st.getVideoTracks()[0]; $('cam').srcObject = st; $('cam').play().catch(() => {});
    caps = t.getCapabilities?.() || {}; torch = wide = false; lens = t.getSettings?.().deviceId || id; t.onended = () => { if (stream === st) { stream = null; syncCam(); panel(); } };
    const L = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'), back = L.filter(d => /back|rear|environment|belakang/i.test(d.label)); lenses = back.length > 1 ? back : L;
    keepAwake(); say('Pastikan semua sudut kertas terlihat, lalu tap 4 sudutnya.', 5000); if (tab === 'tampil' && !S.quad && S.grid !== 'shift') tab = 'posisi';
  } catch (e) {
    if (me !== camReq) return;
    say(e.name === 'NotAllowedError' ? 'Izin kamera ditolak. Buka pengaturan situs di browser, izinkan kamera, lalu coba lagi.' : e.name === 'NotFoundError' ? 'Kamera tidak ditemukan di perangkat ini.' : 'Kamera tidak bisa dibuka. Tutup aplikasi lain yang memakai kamera, lalu coba lagi.', 7000);
  }
  if (S) { syncCam(); panel(); }
}
function killCam() { const s = stream; stream = null; s?.getTracks().forEach(t => t.stop()); $('cam').srcObject = null; }
function stopCam() { camReq++; killCam(); wake?.release?.().catch(() => {}); wake = null; if (S) syncCam(); }
function syncCam() { $('draw').classList.toggle('nocam', !stream && !frozen); $('camBtn').textContent = stream ? 'Matikan kamera' : 'Nyalakan kamera'; $('camBtn').classList.toggle('main', !stream); }
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.hidden || !stream) return; keepAwake(); const t = stream.getVideoTracks()[0]; if (t.readyState === 'ended') startCam(lens); else $('cam').play().catch(() => {}); });
const tune = c => stream.getVideoTracks()[0].applyConstraints({ advanced: [c] });

const ACT = {
  add: () => $('file').click(), resume: () => openDraw(all().find(i => i.id === store.get('j:last'))),
  back: () => history.length > 1 && location.hash === '#gambar' ? history.back() : closeDraw(),
  undo() { if (!undo.length) return; S = JSON.parse(undo.pop()); markT = 0; analyse(); panel(); save(); },
  camera: () => stream ? (stopCam(), panel()) : startCam(lens),
  prev: () => step(-1), next: () => step(1), lock() { tapping = null; setLock(true); say(''); }, tap: startTap,
  free() { mark(); S.pos = 'free'; render(); panel(); save(); }, turn() { mark(); S.land = !S.land; S.paper = fit(...sheet(), .92); S.cellq = null; render(); panel(); save(); },
  fit() { mark(); if (inPaper()) S.paper = fit(...sheet(), .92); else S.free = fit(vw(), vh() - 330, .9); render(); sync(); save(); },
  blink() { blink ? stopBlink() : startBlink(); panel(); },
  freeze() {
    const c = $('frozen'), v = $('cam'); if (!frozen) { if (!v.videoWidth) return; c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); }
    frozen = !frozen; c.hidden = !frozen; if (frozen) say('Atur transparansi atau nyalakan kedip untuk melihat bagian yang meleset.', 4500); syncCam(); panel();
  },
  async shot() { const b = await toBlob($('frozen'), 'image/jpeg', .92), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'hasil-gambar.jpg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); },
  lens() { const i = lenses.findIndex(l => l.deviceId === lens); startCam(lenses[(i + 1) % lenses.length].deviceId); },
  torch() { tune({ torch: !torch }).then(() => { torch = !torch; panel(); }).catch(() => say('Senter tidak bisa dinyalakan.')); },
  wide() { tune({ zoom: wide ? 1 : caps.zoom.min }).then(() => { wide = !wide; panel(); say('Tampilan kamera berubah. Tap ulang 4 sudut kertas.'); }).catch(() => say('Zoom kamera tidak didukung.')); }
};
document.addEventListener('click', e => { const a = e.target.closest('[data-act]')?.dataset.act; if (a) ACT[a](); });
addEventListener('keydown', e => { if (!S || /INPUT|SELECT/.test(e.target.tagName) || $('dlg').open) return; if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
let lastW = 0; addEventListener('resize', () => { if (!S) return; const w = vw(); if (lastW && w !== lastW && (S.quad || S.cellq)) say('Layar berputar. Tap ulang 4 sudutnya.'); lastW = w; render(); layout(); });
$('cam').addEventListener('loadedmetadata', layout); $('cam').addEventListener('resize', layout);

/* ---------- Mulai ---------- */
const art = c => `<svg viewBox="0 0 400 368" class="${c ? 'hot' : ''}" aria-hidden="true"><g fill="none" stroke="${c || '#aab0b4'}" stroke-width="${c ? 4.5 : 3}" stroke-linecap="round" stroke-linejoin="round" transform="translate(36 0) scale(.82)">${SAMPLES[0].body.replaceAll('fill="#111"', `fill="${c || '#aab0b4'}"`)}</g></svg>`;
$('art').innerHTML = art('') + art('#ff5a1f') + '<i class="scan"></i><svg viewBox="0 0 400 368" aria-hidden="true"><path d="M24 58V38q0-14 14-14h20M342 24h20q14 0 14 14v20M376 310v20q0 14-14 14h-20M58 344H38q-14 0-14-14v-20" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/></svg>';
if (location.hash) history.replaceState(null, '', location.pathname);
renderLib();
tx('readonly', s => s.getAll()).then(r => { items = r.sort((a, b) => b.at - a.at); renderLib(); }).catch(() => {});
}
