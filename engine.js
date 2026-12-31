// Mesin pengolah gambar: semua dihitung di HP, tidak ada yang dikirim keluar.
const Engine = (() => {
  const MAX = 1100;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // Gambar -> kanvas kerja (latar transparan dijadikan putih)
  function prepare(img) {
    const k = Math.min(1, MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const gray = new Float32Array(c.width * c.height);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4)
      gray[i] = .299 * d[j] + .587 * d[j + 1] + .114 * d[j + 2];
    return { w: c.width, h: c.height, rgba: d, gray };
  }

  // Tebak jenis gambar: lineart, anime, atau foto
  function guess({ w, h, rgba, gray }) {
    let white = 0, dark = 0, sat = 0, flat = 0, n = 0;
    const st = Math.max(1, Math.round(Math.max(w, h) / 400));
    for (let y = 0; y < h - 1; y += st) for (let x = 0; x < w - 1; x += st) {
      const i = y * w + x, j = i * 4;
      const mx = Math.max(rgba[j], rgba[j + 1], rgba[j + 2]), mn = Math.min(rgba[j], rgba[j + 1], rgba[j + 2]);
      if (gray[i] > 215) white++;
      if (gray[i] < 40) dark++;
      sat += (mx - mn) / 255;
      if (Math.abs(gray[i] - gray[i + 1]) < 1.6 && Math.abs(gray[i] - gray[i + w]) < 1.6) flat++;
      n++;
    }
    if (sat / n < .07 && white / n > .55) return { type: 'lineart', invert: false };
    if (sat / n < .07 && dark / n > .7) return { type: 'lineart', invert: true };
    return { type: flat / n > .62 ? 'anime' : 'foto', invert: false };
  }

  function boxBlur(src, w, h, r, times = 2) {
    if (r < 1) return src;
    let a = src, b = new Float32Array(src.length);
    const n = 2 * r + 1;
    for (let t = 0; t < times; t++) {
      for (let y = 0; y < h; y++) {
        const o = y * w; let s = 0;
        for (let k = -r; k <= r; k++) s += a[o + clamp(k, 0, w - 1)];
        for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
      }
      const c = new Float32Array(src.length);
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += b[clamp(k, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) { c[y * w + x] = s / n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; }
      }
      a = c;
    }
    return a;
  }

  // Kelompokkan piksel yang tersambung
  function label(mask, w, h) {
    const id = new Int32Array(mask.length), size = [0], stack = [];
    for (let s = 0; s < mask.length; s++) {
      if (!mask[s] || id[s]) continue;
      const k = size.length; let n = 0; id[s] = k; stack.push(s);
      while (stack.length) {
        const i = stack.pop(), x = i % w, y = (i - x) / w; n++;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const j = Y * w + X;
          if (mask[j] && !id[j]) { id[j] = k; stack.push(j); }
        }
      }
      size.push(n);
    }
    return { id, size };
  }

  // Kelompok terpanjang masuk tahap awal
  function rank(size, cuts, first) {
    const total = size.reduce((a, b) => a + b, 0) || 1, out = new Uint8Array(size.length);
    let run = 0;
    size.map((n, i) => [n, i]).filter(p => p[1]).sort((a, b) => b[0] - a[0]).forEach(([n, i]) => {
      const f = run / total; run += n;
      let s = 0; while (s < cuts.length && f >= cuts[s]) s++;
      out[i] = first + s;
    });
    return out;
  }

  // Foto & anime: cari tepi (Canny)
  function edges(p, o) {
    const { w, h } = p, g = boxBlur(p.gray, w, h, o.type === 'foto' ? 2 : 1);
    const N = w * h, mag = new Float32Array(N), thin = new Uint8Array(N), dir = new Uint8Array(N);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, a = g[i - w - 1], b = g[i - w], c = g[i - w + 1], d = g[i - 1], e = g[i + 1], f = g[i + w - 1], k = g[i + w], l = g[i + w + 1];
      const gx = c + 2 * e + l - a - 2 * d - f, gy = f + 2 * k + l - a - 2 * b - c;
      mag[i] = Math.hypot(gx, gy) / 4;
      const ax = Math.abs(gx), ay = Math.abs(gy);
      dir[i] = ay < .414 * ax ? 0 : ax < .414 * ay ? 1 : gx * gy > 0 ? 2 : 3;
    }
    const hi = 60 * Math.exp(-3.2 * o.detail / 100), lo = hi * .4, off = [1, w, w + 1, w - 1];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, m = mag[i], q = off[dir[i]];
      if (m >= lo && m >= mag[i - q] && m > mag[i + q]) thin[i] = m >= hi ? 2 : 1;
    }
    const { id, size } = label(thin, w, h), strong = new Uint8Array(size.length);
    for (let i = 0; i < N; i++) if (thin[i] === 2) strong[id[i]] = 1;
    const min = 8 + (100 - o.detail) * .4;
    for (let k = 1; k < size.length; k++) if (!strong[k] || size[k] < min) size[k] = 0;
    const st = rank(size, [.5, .8], 1);
    const alpha = new Uint8Array(N), stage = new Uint8Array(N).fill(9), r = o.thick / 2, R = Math.ceil(r + .5);
    const stamp = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const a = clamp(r + .7 - Math.hypot(dx, dy), 0, 1); if (a > 0) stamp.push([dx, dy, a * 255]);
    }
    for (let i = 0; i < N; i++) {
      const k = id[i]; if (!k || !size[k]) continue;
      const x = i % w, y = (i - x) / w;
      for (const [dx, dy, a] of stamp) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X; if (a > alpha[j]) alpha[j] = a; if (st[k] < stage[j]) stage[j] = st[k];
      }
    }
    return { alpha, stage };
  }

  function grow(src, w, h, r) { // filter maksimum terpisah
    if (r < 1) return src;
    const t = new Uint8Array(src.length), o = new Uint8Array(src.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) if (src[y * w + k] > m) m = src[y * w + k];
      t[y * w + x] = m;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) if (t[k * w + x] > m) m = t[k * w + x];
      o[y * w + x] = m;
    }
    return o;
  }

  // Lineart: ambil yang gelap, buang yang putih
  function ink(p, o) {
    const { w, h, gray } = p, N = w * h; let alpha = new Uint8Array(N);
    const level = 80 + o.detail * 1.6;
    for (let i = 0; i < N; i++) alpha[i] = clamp((level - (o.invert ? 255 - gray[i] : gray[i])) * 5, 0, 255);
    alpha = grow(alpha, w, h, Math.max(0, o.thick - 2));
    // Tahap 1 = garis yang bersentuhan dengan latar luar
    const out = new Uint8Array(N), stack = [];
    const push = i => { if (!out[i] && alpha[i] < 90) { out[i] = 1; stack.push(i); } };
    for (let x = 0; x < w; x++) { push(x); push(N - 1 - x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (stack.length) {
      const i = stack.pop(), x = i % w;
      if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < N - w) push(i + w);
    }
    const near = grow(out, w, h, Math.max(4, Math.round(Math.max(w, h) * .014)));
    const inner = new Uint8Array(N), stage = new Uint8Array(N).fill(9);
    for (let i = 0; i < N; i++) if (alpha[i] > 20) { if (near[i]) stage[i] = 1; else inner[i] = 1; }
    const { id, size } = label(inner, w, h), st = rank(size, [.6], 2);
    for (let i = 0; i < N; i++) if (id[i]) stage[i] = st[id[i]];
    return { alpha, stage };
  }

  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));

  // Bagian berat (dicache), lalu paint() untuk warna & tahap
  function analyse(p, o) {
    if (o.mode === 'line') return o.type === 'lineart' ? ink(p, o) : edges(p, o);
    if (o.mode === 'shade') {
      const { w, h } = p, g = boxBlur(p.gray, w, h, 3), hist = new Uint32Array(256), n = o.levels;
      for (const v of g) hist[clamp(v | 0, 0, 255)]++;
      const pct = f => { let s = 0; for (let i = 0; i < 256; i++) if ((s += hist[i]) >= f * g.length) return i; return 255; };
      const a = pct(.02), b = Math.max(a + 1, pct(.98)), tone = new Uint8Array(g.length);
      for (let i = 0; i < g.length; i++) tone[i] = n - 1 - clamp(Math.floor((g[i] - a) / (b - a) * n), 0, n - 1);
      return { tone };
    }
    return {};
  }

  function paint(p, m, o, stage) {
    const { w, h, rgba } = p, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, N = w * h;
    if (o.mode === 'line') {
      const [r, G, b] = hex(o.color), lim = stage || 3;
      for (let i = 0, j = 0; i < N; i++, j += 4) if (m.alpha[i] && (m.stage[i] <= lim || !stage)) { d[j] = r; d[j + 1] = G; d[j + 2] = b; d[j + 3] = m.alpha[i]; }
    } else if (o.mode === 'shade') {
      const [r, G, b] = hex(o.color), top = o.levels - 1, lim = stage || top, t = m.tone;
      for (let i = 0, j = 0; i < N; i++, j += 4) {
        const v = Math.min(t[i], lim), edge = i >= w && (v !== Math.min(t[i - w], lim) || v !== Math.min(t[i - 1], lim));
        d[j] = r; d[j + 1] = G; d[j + 2] = b; d[j + 3] = edge ? 255 : v / top * 170;
      }
    } else {
      const k = o.contrast / 100;
      for (let j = 0; j < N * 4; j += 4) {
        let r = clamp((rgba[j] - 128) * k + 128, 0, 255), G = clamp((rgba[j + 1] - 128) * k + 128, 0, 255), b = clamp((rgba[j + 2] - 128) * k + 128, 0, 255), a = 255;
        if (o.nowhite) { // putih -> bening, warna lain tetap
          a = 255 - Math.min(r, G, b);
          if (a) { const q = 255 / a; r = 255 - (255 - r) * q; G = 255 - (255 - G) * q; b = 255 - (255 - b) * q; }
        }
        d[j] = r; d[j + 1] = G; d[j + 2] = b; d[j + 3] = a;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  // Matriks perspektif dari 4 titik ke 4 titik
  function homography(s, t) {
    const A = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = s[i], [u, v] = t[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) {
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      if (Math.abs(A[c][c]) < 1e-10) return null;
      for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    return [...A.map((r, i) => r[8] / r[i]), 1];
  }
  const apply = (H, [x, y]) => { const k = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / k, (H[3] * x + H[4] * y + H[5]) / k]; };
  const css = H => `matrix3d(${[H[0], H[3], 0, H[6], H[1], H[4], 0, H[7], 0, 0, 1, 0, H[2], H[5], 0, H[8]].map(v => v.toFixed(12)).join()})`;

  return { prepare, guess, analyse, paint, homography, apply, css };
})();
