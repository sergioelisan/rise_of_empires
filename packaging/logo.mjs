// Gera a logo do jogo: a sigla RoE, em letras de letreiro vitoriano, sobre um globo de latão.
// Uso: node packaging/logo.mjs (precisa de web/node_modules e do Inkscape, que faz o PNG)
//   web/src/logo.svg                 emblema do menu, com todos os detalhes
//   packaging/rise-of-empires.svg    ícone do sistema, com menos traços e letras maiores
//   web/electron/icon.png            o mesmo ícone para a janela e a aba
//   packaging/icon.png               o mesmo, grande, para os instaladores de Windows, macOS e AppImage
//   android/…/icon_foreground.png    o mesmo, para o ícone adaptável do Android

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

const root = new URL("..", import.meta.url);
const at = (path) => fileURLToPath(new URL(path, root));
const n = (v) => String(Math.round(v * 10) / 10);
const RAD = Math.PI / 180;

// --- Letras: contornos tirados da Playfair Display SC (OFL), a fonte dos títulos do jogo ---

function openFont(file) {
  const woff = readFileSync(file);
  const tables = {};
  for (let i = 0, p = 44; i < woff.readUInt16BE(12); i++, p += 20) {
    const [offset, packed, size] = [4, 8, 12].map((d) => woff.readUInt32BE(p + d));
    const data = woff.subarray(offset, offset + packed);
    tables[woff.toString("latin1", p, p + 4)] = packed < size ? inflateSync(data) : data;
  }
  const { cmap, glyf, head, loca } = tables;
  const long = head.readInt16BE(50) === 1;
  const start = (g) => (long ? loca.readUInt32BE(g * 4) : loca.readUInt16BE(g * 2) * 2);

  function glyphIndex(char) {
    const code = char.codePointAt(0);
    for (let i = 0; i < cmap.readUInt16BE(2); i++) {
      const t = cmap.readUInt32BE(8 + i * 8);
      if (cmap.readUInt16BE(t) !== 4) continue;
      const segments = cmap.readUInt16BE(t + 6);
      for (let s = 0; s < segments; s += 2) {
        if (code > cmap.readUInt16BE(t + 14 + s)) continue;
        const first = cmap.readUInt16BE(t + 16 + segments + s);
        const delta = cmap.readUInt16BE(t + 16 + segments * 2 + s);
        const rangeAt = t + 16 + segments * 3 + s;
        const range = cmap.readUInt16BE(rangeAt);
        if (!range) return (code + delta) & 0xffff;
        return (cmap.readUInt16BE(rangeAt + range + (code - first) * 2) + delta) & 0xffff;
      }
    }
    throw new Error(`a fonte não tem "${char}"`);
  }

  /** Contornos do caractere como listas de pontos { x, y, on }, com y para cima. */
  return (char) => {
    let p = start(glyphIndex(char));
    const count = glyf.readInt16BE(p);
    if (count < 1) throw new Error(`"${char}" é um glifo composto`);
    p += 10;
    const ends = Array.from({ length: count }, (_, i) => glyf.readUInt16BE(p + i * 2));
    p += count * 2;
    p += 2 + glyf.readUInt16BE(p);
    const total = ends.at(-1) + 1;
    const flags = [];
    while (flags.length < total) {
      const flag = glyf[p++];
      flags.push(flag);
      if (flag & 8) for (let r = glyf[p++]; r > 0; r--) flags.push(flag);
    }
    const axis = (short, same) => {
      let v = 0;
      return flags.map((flag) => {
        if (flag & short) v += flag & same ? glyf[p++] : -glyf[p++];
        else if (!(flag & same)) { v += glyf.readInt16BE(p); p += 2; }
        return v;
      });
    };
    const xs = axis(2, 16);
    const ys = axis(4, 32);
    return ends.map((end, i) => {
      const points = [];
      for (let k = i ? ends[i - 1] + 1 : 0; k <= end; k++) points.push({ x: xs[k], y: ys[k], on: flags[k] & 1 });
      return points;
    });
  };
}

/** Encaixa o glifo na caixa pedida e devolve o caminho SVG. */
function letter(contours, x, y, width, height) {
  const all = contours.flat();
  const [x0, x1] = [Math.min(...all.map((q) => q.x)), Math.max(...all.map((q) => q.x))];
  const [y0, y1] = [Math.min(...all.map((q) => q.y)), Math.max(...all.map((q) => q.y))];
  const put = (q) => `${n(x + ((q.x - x0) / (x1 - x0)) * width)} ${n(y + ((y1 - q.y) / (y1 - y0)) * height)}`;
  const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  return contours.map((points) => {
    const first = points.findIndex((q) => q.on);
    const ring = [...points.slice(first), ...points.slice(0, first + 1)];
    let d = `M${put(ring[0])}`;
    for (let i = 1; i < ring.length; i++) {
      if (ring[i].on) d += `L${put(ring[i])}`;
      else if (ring[i + 1].on) d += `Q${put(ring[i])} ${put(ring[++i])}`;
      else d += `Q${put(ring[i])} ${put(middle(ring[i], ring[i + 1]))}`;
    }
    return `${d}Z`;
  }).join("");
}

// --- Globo: projeção ortográfica de um litoral simplificado, desenhado à mão em [longitude, latitude] ---

const LANDS = [
  // Eurásia
  "-9 37 -9 43 -2 43.5 -1 46 -4.5 48.4 -1.5 49.5 2 51 5 53.3 8.5 54 8 57 10.5 57.5 10.5 54.3 14 54 19 54.5 21 57 24 57.3 24 59 30 60 23 60 21.5 61.5 25 65 22 65.8 17.5 62 18.5 60 16.5 57 14 55.5 12.8 55.6 11 59 7 58 5 61 10 64 15 68.5 25 71 31 70 41 67 40 66 33 66.5 35 64 40 64.5 44 66 44 68.5 54 68.5 60 69 68 68.5 67 72 72 73 73 68 80 73 87 75 100 76.5 105 78 113 75 113 73.5 130 71 140 72.5 160 70 180 69 170 60 162 56 156 51 155 57 142 59 135 54.5 141 52 140 48 132 43 128 40 129 36 126 34.5 126 38 121 39.5 118 39 122 37 119 35 122 31 120 26 114 22.5 108 21.5 106 19 109 13 105 9 102 12.5 100 13 99.5 9 103.5 4 104 1.4 101 3 98.5 8 98 14 95 16 91.5 22.5 87 21.5 80 15.5 80 11 77.5 8 73 17 72.5 21 69 22.3 67 25 61.5 25.2 57 26.8 51 28 48.5 30 50 27 51.5 25 54 24 56.3 26 59.8 22.5 55 17 45 12.8 43 13 42.5 16.5 39 21 35 28 34.5 31.5 36 36 31 36.5 27.5 37 26.5 39 29 41 35 42 41 41.3 37 45 39 47 35 46.2 33.5 44.5 32.5 46 30.5 46 28 43 28.5 41.2 26 40.8 23 40.3 24 38 22.5 36.5 19.5 41 19.5 42 14 45 12.3 45.2 13.5 43.5 16 42 18.5 40 16.5 38.5 15.7 38 15.5 40 10.5 43 8.5 44.3 4 43.4 3 42 0 39.5 -2 36.8 -5.5 36",
  // África
  "-6 35.7 -2 35 3 37 10 37.3 11 34 15 32.3 20 31 20 33 25 31.7 29 31 32.3 31.2 32.6 30 34 27 36 23 37.3 20 39.5 15.5 43 12 44 10.5 51 12 51 10 48 5 44 1 41 -2 39 -5 39.5 -9 40.7 -15 37 -18 35 -20 35.5 -24 33 -26 32 -29 28 -33 22 -34 18.3 -34.3 17 -29 14.5 -23 12 -17 13.5 -11 12 -6 9 -1 9.5 3.5 6 4.3 3 6.4 -2 4.8 -7.5 4.4 -13 8.5 -17 13 -17 21 -14 26 -10 30 -9.5 32",
  // Madagascar, Grã-Bretanha, Irlanda, Islândia, Sicília, Sardenha, Creta, Chipre e Ceilão
  "49.3 -12 50.4 -15.5 47 -25 44 -24.5 43.5 -21.5 44.3 -17",
  "-5.5 50 1.4 51.2 1.7 52.7 -1.5 55 -2 57.5 -5 58.6 -5 55 -3 54 -5 52",
  "-6 52.2 -10 51.7 -10 54 -7 55.3 -5.7 54.5",
  "-22 64 -14 64.7 -15 66.3 -24 65.8",
  "12.5 38 15.5 38.2 15 36.8",
  "8.3 41 9.7 41 9.5 39.1 8.5 39",
  "23.5 35.5 26.3 35.2 24.8 34.9",
  "32.4 34.9 34.5 35.6 33.6 34.7",
  "80 9.7 81.8 7.5 80.5 6",
  // Groenlândia e o leste da América do Sul, na borda
  "-45 60 -40 65 -22 70 -18 77 -30 83 -60 82 -70 77 -53 68",
  "-35 -7 -39 -15 -41 -22 -48 -27 -53 -34 -58 -38 -65 -42 -75 -50 -75 10 -60 8 -50 0 -44 -2.5",
].map(pairs);
const CASPIAN = pairs("47 43 51 47 53 45 51 43 54 41 54 37 50 37.3 49 40.5");

function pairs(text) {
  const v = text.split(" ").map(Number);
  return Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2], v[i * 2 + 1]]);
}

function globe({ cx, cy, r, lon, lat, tilt }) {
  const [s0, c0] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
  const [st, ct] = [Math.sin(tilt * RAD), Math.cos(tilt * RAD)];
  /** Ponto na tela. O que está do outro lado é empurrado para a borda. */
  const project = ([lo, la]) => {
    const [sl, cl] = [Math.sin(la * RAD), Math.cos(la * RAD)];
    const [sd, cd] = [Math.sin((lo - lon) * RAD), Math.cos((lo - lon) * RAD)];
    let x = cl * sd;
    let y = c0 * sl - s0 * cl * cd;
    const front = s0 * sl + c0 * cl * cd > 0;
    if (!front) { const k = 1.1 / Math.hypot(x, y); x *= k; y *= k; }
    return { x: cx + r * (x * ct + y * st), y: cy - r * (y * ct - x * st), front };
  };
  /** Divide os lados longos, para a costa acompanhar a curvatura. */
  const dense = (points) => points.flatMap(([lo, la], i) => {
    const [lo1, la1] = points[(i + 1) % points.length];
    const parts = Math.ceil(Math.hypot(lo1 - lo, la1 - la) / 8);
    return Array.from({ length: parts }, (_, k) => [lo + ((lo1 - lo) * k) / parts, la + ((la1 - la) * k) / parts]);
  });
  const shape = (points) => `M${dense(points).map(project).map((q) => `${n(q.x)} ${n(q.y)}`).join("L")}Z`;
  const line = (points) => {
    let d = "";
    let drawing = false;
    for (const q of points.map(project)) {
      if (q.front) d += `${drawing ? "L" : "M"}${n(q.x)} ${n(q.y)}`;
      drawing = q.front;
    }
    return d;
  };
  const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
  return {
    land: [...LANDS, CASPIAN].map(shape).join(""),
    grid: (step) =>
      range(-180, 180 - step, step).map((lo) => line(range(-90 + step, 90 - step, 5).map((la) => [lo, la]))).join("") +
      range(-90 + step, 90 - step, step).map((la) => line(range(-180, 180, 5).map((lo) => [lo, la]))).join(""),
  };
}

// --- Composição ---

const glyph = openFont(at("web/node_modules/@fontsource/playfair-display-sc/files/playfair-display-sc-latin-900-normal.woff"));

function logo({ detailed }) {
  const [cx, cy, r] = detailed ? [256, 256, 188] : [256, 256, 214];
  const ball = globe({ cx, cy, r, lon: 28, lat: 24, tilt: 12 });
  const ring = detailed ? 30 : 26;
  const mid = r + ring / 2;

  const [top, height] = detailed ? [160, 190] : [138, 232];
  const R = letter(glyph("R"), 10, top, 222, height);
  const E = letter(glyph("E"), 311, top, 174, height);
  const o = letter(glyph("o"), 213, top, 95, height * 0.56);
  const word = R + o + E;
  // Losango sob o "o" elevado, como nas abreviaturas dos letreiros.
  const [ox, oy] = [272, top + height * 0.79];
  const mark = detailed ? `M${ox - 11} ${n(oy)}L${ox} ${n(oy - 13)}L${ox + 11} ${n(oy)}L${ox} ${n(oy + 13)}Z` : "";
  const depth = detailed ? 11 : 13;
  const steps = Array.from({ length: depth }, (_, i) => `<use href="#w" x="${i + 1}" y="${i + 1}"/>`).join("");

  const ticks = Array.from({ length: 72 }, (_, i) => {
    const a = i * 5 * RAD;
    const [from, to] = [r + 8, r + (i % 6 ? 15 : 22)];
    return `M${n(cx + from * Math.cos(a))} ${n(cy + from * Math.sin(a))}L${n(cx + to * Math.cos(a))} ${n(cy + to * Math.sin(a))}`;
  }).join("");
  const finial = (sign) =>
    `<g transform="rotate(12 ${cx} ${cy}) translate(${cx} ${cy + sign * (r + ring)}) scale(1 ${sign})">` +
    `<path d="M-13-2h26l-5 8h-16z"/><circle cy="13" r="8.5"/></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <title>Rise of Empires</title>
  <!-- Gerado por packaging/logo.mjs -->
  <defs>
    <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f0d48a"/><stop offset=".45" stop-color="#c9983f"/><stop offset="1" stop-color="#7d571c"/>
    </linearGradient>
    <radialGradient id="sea" cx=".36" cy=".3" r=".8">
      <stop offset="0" stop-color="#3d6a52"/><stop offset=".55" stop-color="#21402f"/><stop offset="1" stop-color="#0f2018"/>
    </radialGradient>
    <linearGradient id="face" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff8e4"/><stop offset="1" stop-color="#ecd29a"/>
    </linearGradient>
    <clipPath id="ball"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>${detailed ? `
    <clipPath id="night"><path clip-rule="evenodd" d="M0 0H512V512H0ZM${cx - 24 - r} ${cy - 26}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z"/></clipPath>
    <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 2.500H5" stroke="#0c1812" stroke-width="2"/></pattern>` : ""}
    <path id="w" d="${word}${mark}"/>
  </defs>
  <g fill="url(#brass)" stroke="#22100a" stroke-width="4">${detailed ? finial(-1) + finial(1) : ""}</g>
  <circle cx="${cx}" cy="${cy}" r="${mid}" fill="none" stroke="#22100a" stroke-width="${ring + 6}"/>
  <circle cx="${cx}" cy="${cy}" r="${mid}" fill="none" stroke="url(#brass)" stroke-width="${ring - 4}"/>${detailed ? `
  <path d="${ticks}" stroke="#3d1d12" stroke-width="2"/>` : ""}
  <g clip-path="url(#ball)">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#sea)"/>
    <path d="${ball.grid(detailed ? 15 : 30)}" fill="none" stroke="#c9983f" stroke-opacity="${detailed ? 0.4 : 0.45}" stroke-width="${detailed ? 1.4 : 4}"/>
    <path d="${ball.land}" fill="#c39a50" fill-rule="evenodd" stroke="#2b1a10" stroke-width="${detailed ? 2.5 : 4}" stroke-linejoin="round"/>${detailed ? `
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#hatch)" clip-path="url(#night)" opacity=".75"/>` : ""}
  </g>
  <g fill="#22100a" stroke="#22100a" stroke-width="${detailed ? 13 : 18}" stroke-linejoin="round"><use href="#w"/><use href="#w" x="${depth}" y="${depth}"/>${steps}</g>
  <g fill="#7a1f1c" stroke="#7a1f1c" stroke-width="3" stroke-linejoin="round">${steps}</g>
  <use href="#w" fill="url(#face)" stroke="#22100a" stroke-width="${detailed ? 3 : 2}" stroke-linejoin="round" paint-order="stroke"/>
</svg>
`;
}

writeFileSync(at("web/src/logo.svg"), logo({ detailed: true }));
writeFileSync(at("packaging/rise-of-empires.svg"), logo({ detailed: false }));
const png = (size, path) =>
  execFileSync("inkscape", [at("packaging/rise-of-empires.svg"), "-w", size, "-h", size, "-o", at(path)].map(String), { stdio: "ignore" });
png(256, "web/electron/icon.png");
png(1024, "packaging/icon.png");
png(432, "android/app/src/main/res/drawable-nodpi/icon_foreground.png");
