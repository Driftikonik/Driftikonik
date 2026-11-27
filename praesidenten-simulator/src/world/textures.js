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

export function textTexture(text, { w = 512, h = 128, bg = "#141c2b", fg = "#ffffff", size = 58, radius = 18, stroke = null, font = "Barlow Condensed" } = {}) {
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
    x.fillStyle = fg;
    x.font = `700 ${size}px "${font}", "Arial Narrow", Arial, sans-serif`;
    x.textAlign = "center";
    x.textBaseline = "middle";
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

export const asphaltTexture = (rep) =>
  make(256, 256, (x, w, h) => {
    const R = rng(23);
    x.fillStyle = "#3b3f46";
    x.fillRect(0, 0, w, h);
    speckle(x, w, h, ["#34383f", "#43474e", "#2f3238", "#4a4e55"], 3800, R, 2);
  }, { repeat: rep });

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
export function facade(wm, hm, style = "classic", seed = 1, maxPx = 512) {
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
  return { map, emissive };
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
