// =====================================================================
//  3D-Stadt · prozedurale Texturen (Canvas)
//  Fassaden mit Nachtbeleuchtung, Asphalt, Gras, Pflaster, Böden, Schilder.
// =====================================================================
import { CanvasTexture, SRGBColorSpace, RepeatWrapping } from "three";

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
export const hash = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

// Bildstufen (Mipmaps) für Blatt- und Halmbilder mit Durchsicht: Beim Verkleinern bleibt der
// Anteil deckender Pixel gleich. Sonst sinkt die Deckkraft in der Ferne unter die Schwelle
// des Alpha-Tests und die Blätter verschwinden (Hecken und Büsche wirken dann glatt).
// Gibt die Stufen bis 1×1 zurück (Seitenlängen als Zweierpotenz); tex.mipmaps = …
export function coverageMips(canvas, cutoff = 0.5) {
  const cut = cutoff * 255;
  const cover = (d, k) => {
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] * k > cut) n++;
    return n / (d.length / 4);
  };
  const target = cover(canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data, 1);
  const levels = [canvas];
  let raw = canvas, w = canvas.width, h = canvas.height;
  while (w > 1 || h > 1) {
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    // ungedehnte Kette weiter verkleinern, davon eine Kopie mit gedehnter Deckkraft als Stufe
    const r = document.createElement("canvas");
    r.width = w;
    r.height = h;
    const rx = r.getContext("2d");
    rx.imageSmoothingQuality = "high";
    rx.drawImage(raw, 0, 0, w, h);
    const img = rx.getImageData(0, 0, w, h), d = img.data;
    let lo = 1, hi = 6;
    if (cover(d, 1) >= target) hi = 1;
    else for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (cover(d, m) < target) lo = m; else hi = m; }
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    if (hi !== 1) for (let i = 3; i < d.length; i += 4) d[i] = Math.min(255, d[i] * hi);
    c.getContext("2d").putImageData(img, 0, 0);
    levels.push(c);
    raw = r;
  }
  return levels;
}

function make(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

export function roundRect(x, X, Y, w, h, r) {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + w, Y, X + w, Y + h, r);
  x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r);
  x.arcTo(X, Y, X + w, Y, r);
  x.closePath();
}

export function textTexture(text, { w = 512, h = 128, bg = "#141c2b", fg = "#ffffff", size = 58, radius = 18, stroke = null, font = "Barlow Condensed", shadow = null } = {}) {
  return make(w, h, (x) => {
    if (bg) {
      x.fillStyle = bg;
      roundRect(x, 2, 2, w - 4, h - 4, radius);
      x.fill();
      if (stroke) {
        x.strokeStyle = stroke;
        x.lineWidth = 4;
        x.stroke();
      }
    }
    // eine Schriftliste („Georgia, serif“) wird unverändert übernommen
    x.font = font.includes(",") ? `700 ${size}px ${font}` : `700 ${size}px "${font}", "Arial Narrow", Arial, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    if (shadow) {
      // Schlagschatten: Lettern wirken aufgesetzt
      x.fillStyle = shadow;
      x.fillText(text, w / 2 + 3, h / 2 + 7, w - 28);
    }
    x.fillStyle = fg;
    x.fillText(text, w / 2, h / 2 + 3, w - 28);
  });
}

function speckle(x, w, h, colors, n, R, size = 2) {
  for (let i = 0; i < n; i++) {
    x.fillStyle = colors[Math.floor(R() * colors.length)];
    x.fillRect(R() * w, R() * h, size * (0.5 + R()), size * (0.5 + R()));
  }
}

export const grassTexture = (rep) =>
  make(256, 256, (x, w, h) => {
    const R = rng(11);
    x.fillStyle = "#5f7f4c";
    x.fillRect(0, 0, w, h);
    speckle(x, w, h, ["#55743f", "#6a8a55", "#4d6b3c", "#728f5a"], 2600, R, 3);
  }, { repeat: rep });

function cracks(x, w, h, R, n, color, width) {
  x.strokeStyle = color;
  x.lineWidth = width;
  for (let i = 0; i < n; i++) {
    let cx = R() * w, cy = R() * h;
    x.beginPath();
    x.moveTo(cx, cy);
    for (let k = 0; k < 6; k++) {
      cx += (R() - 0.5) * 34;
      cy += (R() - 0.5) * 34;
      x.lineTo(cx, cy);
    }
    x.stroke();
  }
}
export const asphaltTexture = (rep) =>
  make(256, 256, (x, w, h) => {
    const R = rng(23);
    x.fillStyle = "#3b3f46";
    x.fillRect(0, 0, w, h);
    // ausgebesserte Stellen
    for (let i = 0; i < 5; i++) {
      x.fillStyle = R() < 0.5 ? "rgba(20,22,26,0.16)" : "rgba(90,94,100,0.1)";
      x.fillRect(R() * w, R() * h, 30 + R() * 60, 20 + R() * 40);
    }
    speckle(x, w, h, ["#34383f", "#43474e", "#2f3238", "#4a4e55", "#55595f"], 4200, R, 2);
    cracks(x, w, h, R, 4, "rgba(15,16,18,0.55)", 1.2);
  }, { repeat: rep });
// Relief für Asphalt: Körnung und Risse
export const asphaltBump = (rep) =>
  make(256, 256, (x, w, h) => {
    const R = rng(23);
    x.fillStyle = "#808080";
    x.fillRect(0, 0, w, h);
    speckle(x, w, h, ["#6a6a6a", "#9a9a9a", "#747474", "#8c8c8c", "#a8a8a8"], 6000, R, 2);
    cracks(x, w, h, R, 4, "#3c3c3c", 1.6);
  }, { repeat: rep, srgb: false });
export const pavingBump = (rep) =>
  make(128, 128, (x, w, h) => {
    x.fillStyle = "#9a9a9a";
    x.fillRect(0, 0, w, h);
    const R = rng(5);
    speckle(x, w, h, ["#8e8e8e", "#a6a6a6"], 700, R, 2);
    x.strokeStyle = "#383838";
    x.lineWidth = 3;
    for (let i = 0; i <= 4; i++) {
      x.beginPath();
      x.moveTo(0, (i * h) / 4);
      x.lineTo(w, (i * h) / 4);
      x.moveTo((i * w) / 4, 0);
      x.lineTo((i * w) / 4, h);
      x.stroke();
    }
  }, { repeat: rep, srgb: false });
export const pavingTexture = (rep, base = "#9a9b97") =>
  make(128, 128, (x, w, h) => {
    const R = rng(5);
    x.fillStyle = base;
    x.fillRect(0, 0, w, h);
    speckle(x, w, h, ["#8f908c", "#a5a6a2", "#94958f"], 500, R, 2);
    x.strokeStyle = "rgba(0,0,0,0.18)";
    x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      x.beginPath();
      x.moveTo(0, (i * h) / 4);
      x.lineTo(w, (i * h) / 4);
      x.stroke();
      x.beginPath();
      x.moveTo((i * w) / 4 + (i % 2 ? 0 : 0), 0);
      x.lineTo((i * w) / 4, h);
      x.stroke();
    }
  }, { repeat: rep });

export const woodFloorTexture = (rep, base = "#a77b52") =>
  make(256, 256, (x, w, h) => {
    const R = rng(9);
    const planks = 8;
    for (let i = 0; i < planks; i++) {
      const shade = 0.85 + R() * 0.25;
      x.fillStyle = base;
      x.globalAlpha = 1;
      x.fillRect(0, (i * h) / planks, w, h / planks);
      x.fillStyle = `rgba(0,0,0,${(1 - shade) * 0.8 + 0.05})`;
      x.fillRect(0, (i * h) / planks, w, h / planks);
      x.fillStyle = "rgba(0,0,0,0.25)";
      x.fillRect(0, ((i + 1) * h) / planks - 2, w, 2);
      const cut = R() * w;
      x.fillRect(cut, (i * h) / planks, 2, h / planks);
    }
  }, { repeat: rep });

export const tileFloorTexture = (rep, a = "#d9dcdf", b = "#c8ccd0") =>
  make(128, 128, (x, w, h) => {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        x.fillStyle = (i + j) % 2 ? a : b;
        x.fillRect((i * w) / 4, (j * h) / 4, w / 4, h / 4);
      }
    x.strokeStyle = "rgba(0,0,0,0.12)";
    x.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      x.beginPath();
      x.moveTo(0, (i * h) / 4);
      x.lineTo(w, (i * h) / 4);
      x.moveTo((i * w) / 4, 0);
      x.lineTo((i * w) / 4, h);
      x.stroke();
    }
  }, { repeat: rep });

export const carpetTexture = (rep, base = "#6b2f3a") =>
  make(128, 128, (x, w, h) => {
    const R = rng(3);
    x.fillStyle = base;
    x.fillRect(0, 0, w, h);
    speckle(x, w, h, ["rgba(255,255,255,0.05)", "rgba(0,0,0,0.08)"], 900, R, 2);
  }, { repeat: rep });

// Fassade: map (Tag) + emissive (beleuchtete Fenster nachts)
export function facade(wm, hm, style = "classic", seed = 1, maxPx = 512, withBump = true) {
  const px = 16;
  const W = Math.min(maxPx, Math.max(48, Math.round(wm * px)));
  const H = Math.min(maxPx, Math.max(48, Math.round(hm * px)));
  const floors = Math.max(1, Math.round(hm / 3.3));
  const cols = Math.max(1, Math.floor(wm / (style === "glass" ? 1.8 : 2.7)));
  const fh = H / floors, cw = W / cols;
  const R = rng(seed);
  const lit = [];
  for (let f = 0; f < floors; f++) for (let i = 0; i < cols; i++) lit.push(R() < (style === "shop" && f === floors - 1 ? 1 : 0.42));
  const map = make(W, H, (x) => {
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, W, H);
    speckle(x, W, H, ["rgba(0,0,0,0.035)", "rgba(255,255,255,0.4)"], (W * H) / 60, R, 2);
    if (style === "old") {
      // Ziegelzeichnung, leicht unregelmäßig getönt
      for (let y = 0; y < H; y += 5)
        for (let bx = (y / 5) % 2 ? -6 : 0; bx < W; bx += 12) {
          x.fillStyle = `rgba(${R() < 0.5 ? "0,0,0" : "255,255,255"},${0.03 + R() * 0.05})`;
          x.fillRect(bx + 1, y + 1, 10, 3);
        }
    }
    for (let f = 0; f < floors; f++) {
      const y = f * fh;
      if (style === "old") {
        x.fillStyle = "rgba(0,0,0,0.08)";
        x.fillRect(0, y + fh - 4, W, 4);
      }
      for (let i = 0; i < cols; i++) {
        const shopFloor = style === "shop" && f === floors - 1;
        const gx = i * cw, gw = cw;
        let wx, wy, ww, wh;
        if (style === "glass") {
          wx = gx + 1;
          ww = gw - 2;
          wy = y + 2;
          wh = fh - 4;
        } else if (shopFloor) {
          wx = gx + gw * 0.08;
          ww = gw * 0.84;
          wy = y + fh * 0.18;
          wh = fh * 0.7;
        } else {
          wx = gx + gw * 0.24;
          ww = gw * 0.52;
          wy = y + fh * 0.24;
          wh = fh * 0.5;
        }
        x.fillStyle = "#c9c9c9";
        x.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        const g = x.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, style === "glass" ? "#4b6a86" : "#3f5064");
        g.addColorStop(1, style === "glass" ? "#7d9bb5" : "#56697e");
        x.fillStyle = g;
        if (style === "old") {
          x.beginPath();
          x.moveTo(wx, wy + wh);
          x.lineTo(wx, wy + ww / 2);
          x.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0);
          x.lineTo(wx + ww, wy + wh);
          x.closePath();
          x.fill();
        } else x.fillRect(wx, wy, ww, wh);
        x.fillStyle = "rgba(255,255,255,0.18)";
        x.fillRect(wx + ww * 0.1, wy + wh * 0.08, ww * 0.15, wh * 0.8);
        if (style !== "glass") {
          x.fillStyle = "#b9b9b9";
          x.fillRect(wx + ww / 2 - 1, wy, 2, wh);
        }
      }
    }
  });
  const emissive = make(W, H, (x) => {
    x.fillStyle = "#000000";
    x.fillRect(0, 0, W, H);
    let k = 0;
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < cols; i++) {
        const on = lit[k++];
        if (!on) continue;
        const y = f * fh;
        const shopFloor = style === "shop" && f === floors - 1;
        const gx = i * cw;
        x.fillStyle = shopFloor ? "#fff2cf" : R() < 0.5 ? "#ffcf7a" : "#ffe3a6";
        if (style === "glass") x.fillRect(gx + 1, y + 2, cw - 2, fh - 4);
        else if (shopFloor) x.fillRect(gx + cw * 0.08, y + fh * 0.18, cw * 0.84, fh * 0.7);
        else x.fillRect(gx + cw * 0.24, y + fh * 0.24, cw * 0.52, fh * 0.5);
      }
  });
  // Relief: Wand mit Putz- bzw. Ziegelstruktur, Fenster vertieft, Fensterbänke erhaben
  const bump = !withBump ? null : make(W, H, (x) => {
    const R2 = rng(seed + 3);
    x.fillStyle = "#8a8a8a";
    x.fillRect(0, 0, W, H);
    speckle(x, W, H, ["#7c7c7c", "#989898", "#848484"], (W * H) / 25, R2, 2);
    if (style === "old" || style === "classic") {
      // Ziegel (Altbau) bzw. Putzfugen (klassisch)
      const bh = style === "old" ? 5 : 16;
      x.strokeStyle = style === "old" ? "#606060" : "#777777";
      x.lineWidth = 1;
      for (let y = 0; y < H; y += bh) {
        x.beginPath();
        x.moveTo(0, y);
        x.lineTo(W, y);
        x.stroke();
        if (style === "old")
          for (let bx = (y / bh) % 2 ? 0 : 6; bx < W; bx += 12) {
            x.beginPath();
            x.moveTo(bx, y);
            x.lineTo(bx, y + bh);
            x.stroke();
          }
      }
    }
    for (let f = 0; f < floors; f++)
      for (let i = 0; i < cols; i++) {
        const y = f * fh, gx = i * cw;
        const shopFloor = style === "shop" && f === floors - 1;
        let wx, wy, ww, wh;
        if (style === "glass") [wx, ww, wy, wh] = [gx + 1, cw - 2, y + 2, fh - 4];
        else if (shopFloor) [wx, ww, wy, wh] = [gx + cw * 0.08, cw * 0.84, y + fh * 0.18, fh * 0.7];
        else [wx, ww, wy, wh] = [gx + cw * 0.24, cw * 0.52, y + fh * 0.24, fh * 0.5];
        x.fillStyle = "#b4b4b4"; // Rahmen leicht erhaben
        x.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
        x.fillStyle = "#3a3a3a"; // Glas vertieft
        x.fillRect(wx, wy, ww, wh);
        if (style !== "glass") {
          x.fillStyle = "#d6d6d6"; // Fensterbank
          x.fillRect(wx - 3, wy + wh + 1, ww + 6, 3);
        }
      }
  }, { srgb: false });
  return { map, emissive, bump };
}

export function posterTexture(title, sub, color) {
  return make(256, 360, (x, w, h) => {
    x.fillStyle = color;
    x.fillRect(0, 0, w, h);
    x.fillStyle = "rgba(255,255,255,0.92)";
    x.fillRect(14, 14, w - 28, h - 28);
    x.fillStyle = color;
    x.fillRect(14, h - 120, w - 28, 106);
    x.fillStyle = "#1b1b1b";
    x.font = '700 46px "Barlow Condensed", Arial, sans-serif';
    x.textAlign = "center";
    x.textBaseline = "middle";
    const words = String(title).split(" ");
    const lines = [];
    let cur = "";
    for (const wd of words) {
      if ((cur + " " + wd).trim().length > 11) {
        lines.push(cur.trim());
        cur = wd;
      } else cur += " " + wd;
    }
    lines.push(cur.trim());
    lines.slice(0, 3).forEach((l, i) => x.fillText(l, w / 2, 90 + i * 52, w - 40));
    x.fillStyle = "#ffffff";
    x.font = '700 38px "Barlow Condensed", Arial, sans-serif';
    x.fillText(sub, w / 2, h - 67, w - 40);
  });
}

export function screenTexture(lines, { bg = "#0b1d33", fg = "#7fe0ff", w = 512, h = 256, size = 44 } = {}) {
  return make(w, h, (x) => {
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.fillStyle = fg;
    x.font = `700 ${size}px "IBM Plex Mono", monospace`;
    x.textAlign = "center";
    x.textBaseline = "middle";
    lines.forEach((l, i) => x.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1), w - 30));
  });
}

// Weicher Lichtfleck (radialer Verlauf) für Laternenkreise, Leuchten, Schatten
let _glow = null;
export function glowTexture() {
  if (_glow) return _glow;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.35, "rgba(255,255,255,0.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  _glow = new CanvasTexture(c);
  _glow.colorSpace = SRGBColorSpace;
  return _glow;
}
// Lichtkreis einer Straßenlaterne: Bestrahlungsstärke einer Punktlichtquelle in 4,6 m Höhe
// (E ∝ (1 + (r/h)²)^-1,5) mit weich auslaufendem Rand – kein sichtbarer Scheibenrand
let _lampPool = null;
export function lampPoolTexture() {
  if (_lampPool) return _lampPool;
  const N = 128, c = document.createElement("canvas");
  c.width = c.height = N;
  const x = c.getContext("2d");
  const img = x.createImageData(N, N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const r = Math.hypot(i + 0.5 - N / 2, j + 0.5 - N / 2) / (N / 2);
      const e = Math.pow(1 + (r * 1.9) ** 2, -1.5);
      const t = Math.min(1, Math.max(0, (1 - r) / 0.45));
      const v = r >= 1 ? 0 : e * t * t * (3 - 2 * t);
      const k = (j * N + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(v * 255);
    }
  x.putImageData(img, 0, 0);
  _lampPool = new CanvasTexture(c);
  _lampPool.colorSpace = SRGBColorSpace;
  return _lampPool;
}
// Scheinwerferkegel eines Autos auf der Fahrbahn (oben im Bild = am Auto): fächert sich
// nach vorn auf, hell kurz vor dem Wagen, läuft weich aus – keine Ellipse mit Kante
let _head = null;
export function headBeamTexture() {
  if (_head) return _head;
  const W = 64, H = 128, c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  const img = x.createImageData(W, H);
  const sm = (a, b, t) => {
    const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const v = (j + 0.5) / H; // 0 = am Auto, 1 = fern
      const u = ((i + 0.5) / W) * 2 - 1;
      const half = 0.28 + 0.62 * v; // Kegel wird breiter
      const across = Math.exp(-((u / half) ** 2) * 2.2);
      const along = sm(0, 0.14, v) * Math.pow(1 - v, 1.4) * (1.25 - 0.5 * v);
      const k = (j * W + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(Math.min(1, across * along * 1.35) * 255);
    }
  x.putImageData(img, 0, 0);
  _head = new CanvasTexture(c);
  _head.colorSpace = SRGBColorSpace;
  return _head;
}
// Erleuchteter Eingangsbereich hinter einer Glastür (nachts als Leuchtbild): Deckenspots,
// Rückwand mit Lichtverlauf, Empfangstresen als Silhouette, glänzender Boden, Pflanze am Rand
let _lobby = null;
export function lobbyTexture() {
  if (_lobby) return _lobby;
  const W = 128, H = 160, c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  // Rückwand: oben unter der Decke hell, nach unten wärmer und dunkler
  let g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#fff4dc");
  g.addColorStop(0.18, "#f3d6a6");
  g.addColorStop(0.62, "#a77d50");
  g.addColorStop(0.64, "#6c5138");
  g.addColorStop(1, "#3c2e22");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // Lichtkegel der Deckenspots auf der Wand
  for (const sx of [22, 64, 106]) {
    const r = x.createRadialGradient(sx, 6, 2, sx, 30, 46);
    r.addColorStop(0, "rgba(255,250,235,0.9)");
    r.addColorStop(1, "rgba(255,240,210,0)");
    x.fillStyle = r;
    x.fillRect(sx - 50, 0, 100, 100);
  }
  // Deckenkante
  x.fillStyle = "rgba(60,45,30,0.55)";
  x.fillRect(0, 0, W, 5);
  // Empfangstresen (Silhouette mit heller Oberkante)
  x.fillStyle = "#2a211a";
  x.fillRect(30, 96, 72, 34);
  x.fillStyle = "#e9cfa0";
  x.fillRect(28, 94, 76, 3);
  // Pflanze rechts
  x.fillStyle = "#2c3324";
  for (let i = 0; i < 9; i++) {
    x.beginPath();
    x.ellipse(112 + Math.sin(i * 2.1) * 7, 92 + i * 3, 7, 3, Math.sin(i) * 0.8, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = "#3a2c22";
  x.fillRect(106, 118, 13, 14);
  // Boden mit Spiegelung der Wand
  g = x.createLinearGradient(0, 130, 0, H);
  g.addColorStop(0, "rgba(255,226,180,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0.25)");
  x.fillStyle = g;
  x.fillRect(0, 130, W, H - 130);
  _lobby = new CanvasTexture(c);
  _lobby.colorSpace = SRGBColorSpace;
  return _lobby;
}
// Lichtkegel: oben hell, nach unten auslaufend
let _beam = null;
// Lichtkegel eines Bodenstrahlers auf einer Fassade: unten hell und schmal, nach oben breiter und verblassend
let _wash = null;
export function washTexture() {
  if (_wash) return _wash;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const x = c.getContext("2d");
  const img = x.createImageData(64, 128);
  for (let py = 0; py < 128; py++) {
    const v = 1 - py / 127; // 1 = unten
    const up = 1 - v;
    const half = 0.18 + up * 0.32; // Kegel wird nach oben breiter
    for (let px = 0; px < 64; px++) {
      const u = Math.abs(px / 63 - 0.5);
      const side = Math.max(0, 1 - u / half);
      const a = Math.pow(side, 1.6) * Math.pow(v, 0.7) * (0.35 + 0.65 * Math.min(1, v * 6));
      const i = (py * 64 + px) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * Math.min(1, a));
    }
  }
  x.putImageData(img, 0, 0);
  _wash = new CanvasTexture(c);
  _wash.colorSpace = SRGBColorSpace;
  return _wash;
}
export function beamTexture() {
  if (_beam) return _beam;
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 128;
  const x = c.getContext("2d");
  const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.35)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 4, 128);
  _beam = new CanvasTexture(c);
  _beam.colorSpace = SRGBColorSpace;
  return _beam;
}
// Kontaktschatten unter Figuren, Autos und Bäumen (auch ohne Schattenkarte)
let _blob = null;
export function blobTexture() {
  if (_blob) return _blob;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d");
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(0,0,0,0.75)");
  gr.addColorStop(0.6, "rgba(0,0,0,0.35)");
  gr.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  _blob = new CanvasTexture(c);
  return _blob;
}

// Fahrbahnfarbe mit Abrieb: Weiß ist nie ganz weiß – Reifen schleifen die Farbe ab,
// der Asphalt scheint in Körnern und an den Rändern durch. So leuchten Zebrastreifen
// nachts unter der Laterne nicht mehr wie Lampen, und tagsüber wirken sie nicht aufgeklebt.
export function paintWearTexture(seed = 7) {
  return make(256, 64, (x, w, h) => {
    const r = rng(seed);
    x.fillStyle = "#ffffff";
    x.fillRect(0, 0, w, h);
    // feine Körnung (Glasperlen, Staub)
    for (let i = 0; i < 2600; i++) {
      const v = 200 + Math.floor(r() * 55);
      x.fillStyle = `rgb(${v},${v},${v - 4})`;
      x.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // abgefahrene Stellen: Asphalt schaut durch (mehr in der Mitte der Fahrspur)
    for (let i = 0; i < 80; i++) {
      const px = r() * w, py = r() * h;
      const a = 0.12 + r() * 0.3;
      x.fillStyle = `rgba(70,70,72,${a})`;
      x.beginPath();
      x.ellipse(px, py, 1 + r() * 5, 0.6 + r() * 2.2, r() * Math.PI, 0, Math.PI * 2);
      x.fill();
    }
    // ausgefranste Ränder
    for (const y0 of [0, h]) {
      for (let px = 0; px < w; px += 2) {
        const d = r() * 5;
        x.fillStyle = `rgba(60,60,62,${0.25 + r() * 0.35})`;
        x.fillRect(px, y0 === 0 ? 0 : h - d, 2, d);
      }
    }
  });
}

// Spiegelkegel in der Glaskuppel: senkrechte Spiegel-Facetten, oben heller
export function mirrorConeTexture() {
  const t = make(128, 64, (x, w, h) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const g = x.createLinearGradient(0, 0, 0, h);
      const hi = i % 2 ? 235 : 168;
      g.addColorStop(0, `rgb(${hi},${hi - 6},${hi - 22})`);
      g.addColorStop(1, `rgb(${hi - 70},${hi - 74},${hi - 86})`);
      x.fillStyle = g;
      x.fillRect((i * w) / n, 0, w / n, h);
      x.fillStyle = "rgba(40,40,44,0.9)";
      x.fillRect((i * w) / n, 0, 1.5, h);
    }
  });
  t.wrapS = RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}
