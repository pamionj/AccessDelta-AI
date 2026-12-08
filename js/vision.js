/* ================= modelos COCO-SSD + MobileNet (gorro), calidad, CLAHE y colorimetría ================= */
let model = null;
let hatModel = null;
let modelPromise = null;

const HAT_RE = /\b(hat|hats|sunhat|cap|caps|beanie|beret|bonnet|sombrero|helmet|mortarboard|turban|visor|fez|kepi|cowboy)\b/i;
const HAT_EXCLUDE_RE = /\b(bathing|shower|swimming|bottle|lens|hub|capuchin|cape)\b/i;

function loadModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      const s = $('model-status');
      if (s) s.textContent = 'Modelos: cargando…';
      try {
        if (typeof cocoSsd === 'undefined') throw 0;
        const tasks = [cocoSsd.load()];
        if (typeof mobilenet !== 'undefined') {
          tasks.push(mobilenet.load({ version: 2, alpha: 1.0 }).catch(() => null));
        }
        const [coco, mb] = await Promise.all(tasks);
        model = coco;
        hatModel = mb || null;
        if (s) {
          s.textContent = hatModel ? 'Modelos: listos (COCO + Gorro)' : 'Modelo: listo (COCO-SSD)';
          s.className = 'chip ok';
        }
      } catch (e) {
        if (s) {
          s.textContent = 'Modelo no disponible · solo color';
          s.className = 'chip warn';
        }
        modelPromise = null;
      }
    })();
  }
  return modelPromise;
}

/* Clasifica un recorte cuadrado sin deformar para detectar gorro / jockey / sombrero / capucha / casco */
async function classifyHatCrop(cv, cropRect) {
  const W = cv.width;
  const H = cv.height;
  const cx = cropRect[0] + cropRect[2] / 2;
  const cy = cropRect[1] + cropRect[3] / 2;
  const side = Math.max(32, Math.max(cropRect[2], cropRect[3]));
  const x = Math.max(0, Math.min(W - 32, Math.floor(cx - side / 2)));
  const y = Math.max(0, Math.min(H - 32, Math.floor(cy - side / 2)));
  const w = Math.max(32, Math.min(W - x, Math.floor(side)));
  const h = Math.max(32, Math.min(H - y, Math.floor(side)));

  const hc = document.createElement('canvas');
  hc.width = 224;
  hc.height = 224;
  const ctx = hc.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 224, 224);
  const scale = Math.min(224 / w, 224 / h);
  const dw = Math.round(w * scale);
  const dh = Math.round(h * scale);
  ctx.drawImage(cv, x, y, w, h, Math.round((224 - dw) / 2), Math.round((224 - dh) / 2), dw, dh);

  const preds = await hatModel.classify(hc, 10);
  let sumProb = 0;
  let bestProb = 0;
  let bestLabel = '';
  for (const p of preds) {
    if (HAT_RE.test(p.className) && !HAT_EXCLUDE_RE.test(p.className)) {
      sumProb += p.probability;
      if (p.probability > bestProb) {
        bestProb = p.probability;
        bestLabel = p.className.split(',')[0].trim();
      }
    }
  }
  return {
    score: Math.min(0.99, Math.max(bestProb, sumProb)),
    bestProb,
    label: bestLabel,
    topClass: preds[0]?.className?.split(',')[0]?.trim() || ''
  };
}

/* Detecta gorro evaluando 2 escalas (cabeza cercana + cabeza con contexto) con margen superior */
async function detectHat(cv, cropRects) {
  if (!hatModel) {
    return { detected: null, prob: 0, label: '', topClass: '' };
  }
  try {
    let best = { score: 0, bestProb: 0, label: '', topClass: '' };
    for (const r of cropRects) {
      const res = await classifyHatCrop(cv, r);
      if (res.score > best.score) best = res;
    }
    const detected = best.bestProb >= 0.18 || best.score >= 0.24;
    return {
      detected,
      prob: +best.score.toFixed(3),
      label: detected ? best.label : '',
      topClass: best.topClass
    };
  } catch (e) {
    return { detected: null, prob: 0, label: '', topClass: '' };
  }
}

/* ================= filtro de calidad de imagen (EV04 Sec. 2) ================= */
function checkQuality(source) {
  const tmp = document.createElement('canvas');
  const tw = 160;
  const th = 120;
  tmp.width = tw;
  tmp.height = th;
  const ctx = tmp.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, tw, th);
  const d = ctx.getImageData(0, 0, tw, th).data;

  let sum = 0;
  let sumSq = 0;
  let dark = 0;
  let bright = 0;
  let n = 0;

  for (let i = 0; i < d.length; i += 8) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    sum += lum;
    sumSq += lum * lum;
    if (lum < 32) dark++;
    if (lum > 240) bright++;
    n++;
  }

  const mean = sum / n;
  const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  const darkPct = dark / n;
  const brightPct = bright / n;

  let status = 'ok';
  let label = 'Óptima';
  let reason = 'Iluminación y contraste adecuados.';

  if (mean < 48 || darkPct > 0.65) {
    status = 'dark';
    label = 'Baja luz';
    reason = 'Cuadro oscuro/apagado: activa CLAHE o mejora iluminación.';
  } else if (mean > 218 || brightPct > 0.55) {
    status = 'bright';
    label = 'Sobreexpuesta';
    reason = 'Exceso de brillo/saturación en el cuadro.';
  } else if (std < 14) {
    status = 'flat';
    label = 'Bajo contraste';
    reason = 'Imagen plana o desenfocada.';
  }

  return {
    status,
    label,
    reason,
    ok: status === 'ok',
    mean: Math.round(mean),
    std: Math.round(std),
    darkPct: Math.round(darkPct * 100),
    brightPct: Math.round(brightPct * 100)
  };
}

/* ================= CLAHE sobre canal de luminancia L (Zuiderveld, 1994) ================= */
function applyCLAHE(cv, clipLimit = 2.6, tilesX = 4, tilesY = 4) {
  const W = cv.width;
  const H = cv.height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const total = W * H;

  // Extrae luminancia perceptual (0..255) y detecta oscuridad extrema
  const lum = new Uint8Array(total);
  let meanL = 0;
  for (let p = 0, i = 0; p < total; p++, i += 4) {
    const v = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    lum[p] = v;
    meanL += v;
  }
  meanL /= total;

  // Levantamiento suave de gamma si el cuadro está muy oscuro (entorno nocturno / 0.5x)
  const gamma = meanL < 45 ? 0.58 : meanL < 72 ? 0.78 : 1.0;
  if (gamma !== 1.0) {
    const lutG = new Uint8Array(256);
    for (let k = 0; k < 256; k++) {
      lutG[k] = Math.min(255, Math.round(255 * Math.pow(k / 255, gamma)));
    }
    for (let p = 0; p < total; p++) {
      lum[p] = lutG[lum[p]];
    }
  }

  const tw = W / tilesX;
  const th = H / tilesY;
  const cdfs = [];

  for (let ty = 0; ty < tilesY; ty++) {
    cdfs[ty] = [];
    const y0 = Math.floor(ty * th);
    const y1 = ty === tilesY - 1 ? H : Math.floor((ty + 1) * th);
    for (let tx = 0; tx < tilesX; tx++) {
      const x0 = Math.floor(tx * tw);
      const x1 = tx === tilesX - 1 ? W : Math.floor((tx + 1) * tw);
      const hist = new Uint32Array(256);
      let count = 0;

      for (let y = y0; y < y1; y++) {
        let rowOff = y * W + x0;
        for (let x = x0; x < x1; x++) {
          hist[lum[rowOff++]]++;
          count++;
        }
      }

      const limit = Math.max(1, Math.round((clipLimit * count) / 256));
      let excess = 0;
      for (let b = 0; b < 256; b++) {
        if (hist[b] > limit) {
          excess += hist[b] - limit;
          hist[b] = limit;
        }
      }

      const redist = Math.floor(excess / 256);
      let rem = excess - redist * 256;
      const cdf = new Uint8Array(256);
      let acc = 0;
      const denom = Math.max(1, count);
      for (let b = 0; b < 256; b++) {
        let v = hist[b] + redist + (rem > 0 ? 1 : 0);
        if (rem > 0) rem--;
        acc += v;
        cdf[b] = Math.min(255, Math.round((acc * 255) / denom));
      }
      cdfs[ty][tx] = cdf;
    }
  }

  // Interpolación bilineal entre mosaicos preservando tono RGB
  for (let y = 0; y < H; y++) {
    const gy = (y + 0.5) / th - 0.5;
    const ty0 = Math.max(0, Math.min(tilesY - 1, Math.floor(gy)));
    const ty1 = Math.max(0, Math.min(tilesY - 1, ty0 + 1));
    const fy = Math.max(0, Math.min(1, gy - ty0));

    for (let x = 0; x < W; x++) {
      const gx = (x + 0.5) / tw - 0.5;
      const tx0 = Math.max(0, Math.min(tilesX - 1, Math.floor(gx)));
      const tx1 = Math.max(0, Math.min(tilesX - 1, tx0 + 1));
      const fx = Math.max(0, Math.min(1, gx - tx0));

      const p = y * W + x;
      const lVal = lum[p];
      const top = cdfs[ty0][tx0][lVal] * (1 - fx) + cdfs[ty0][tx1][lVal] * fx;
      const bot = cdfs[ty1][tx0][lVal] * (1 - fx) + cdfs[ty1][tx1][lVal] * fx;
      const newL = top * (1 - fy) + bot * fy;

      const idx = p * 4;
      const origL = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
      // Mezcla 65% CLAHE + 35% original para evitar ruido excesivo en sombras
      const targetL = origL * 0.35 + newL * 0.65;
      const scale = origL > 4 ? Math.min(2.6, targetL / origL) : 1.0;

      d[idx] = Math.min(255, Math.round(d[idx] * scale + (origL <= 4 ? (targetL - origL) * 0.5 : 0)));
      d[idx + 1] = Math.min(255, Math.round(d[idx + 1] * scale + (origL <= 4 ? (targetL - origL) * 0.5 : 0)));
      d[idx + 2] = Math.min(255, Math.round(d[idx + 2] * scale + (origL <= 4 ? (targetL - origL) * 0.5 : 0)));
    }
  }

  ctx.putImageData(img, 0, 0);
}

/* ================= colorimetría HSL / CIELAB / ΔE ================= */
function rgb2hsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  let h = 0;
  let s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r
      ? ((g - b) / d + (g < b ? 6 : 0))
      : mx === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

function colorName(r, g, b) {
  const [h, s, l] = rgb2hsl(r, g, b);
  if (l < 0.14) return 'negro';
  if (l > 0.88) return 'blanco';
  if (s < 0.14) return l < 0.4 ? 'gris oscuro' : l < 0.7 ? 'gris' : 'gris claro';
  if (h < 15 || h >= 345) return l < 0.35 ? 'burdeo' : 'rojo';
  if (h < 40) return l < 0.4 ? 'café' : 'naranjo';
  if (h < 70) return 'amarillo';
  if (h < 165) return 'verde';
  if (h < 200) return 'turquesa';
  if (h < 255) return l < 0.3 ? 'azul marino' : 'azul';
  if (h < 290) return 'morado';
  return 'rosado';
}

function rgb2lab(r, g, b) {
  const f = v => {
    v /= 255;
    return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92;
  };
  const R = f(r);
  const G = f(g);
  const B = f(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const t = v => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
}

function deltaE(a, b) {
  const p = rgb2lab(a.r, a.g, a.b);
  const q = rgb2lab(b.r, b.g, b.b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

function regionColor(cv, [x, y, w, h]) {
  const W = cv.width;
  const H = cv.height;
  x = Math.max(0, Math.floor(x));
  y = Math.max(0, Math.floor(y));
  w = Math.max(2, Math.min(W - x, Math.floor(w)));
  h = Math.max(2, Math.min(H - y, Math.floor(h)));
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h).data;
  const R = [];
  const G = [];
  const B = [];
  let sumLum = 0;
  for (let i = 0; i < d.length; i += 16) {
    R.push(d[i]);
    G.push(d[i + 1]);
    B.push(d[i + 2]);
    sumLum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  const med = a => a.sort((m, n) => m - n)[a.length >> 1];
  const r = med(R);
  const g = med(G);
  const b = med(B);
  const lum = R.length ? Math.round(sumLum / R.length) : 0;
  return { r, g, b, lum, name: colorName(r, g, b) };
}

const sw = c => `<span class="sw" style="background:rgb(${c.r},${c.g},${c.b})"></span>${c.name}`;

function simColor(d) {
  return Math.max(0, Math.round(100 - d * 2.2));
}

/* Probabilidad calibrada de cambio de prenda a partir de diferencia de color y nombre */
function probColorChange(dE, nameA, nameB) {
  const base = 1 / (1 + Math.exp(-(dE - 18) / 5.2));
  const classBoost = nameA !== nameB && dE > 10 ? 0.18 : 0;
  return Math.min(0.99, Math.max(0.01, +(base + classBoost).toFixed(3)));
}

/* Probabilidad de cambio en zona superior de la cabeza (gorro / sombrero / accesorio) */
function probHeadChange(hA, hB) {
  const dE = deltaE(hA, hB);
  const lumDiff = Math.abs((hA.lum ?? 0) - (hB.lum ?? 0));
  const base = 1 / (1 + Math.exp(-(dE - 17) / 5.0));
  const classBoost = hA.name !== hB.name && dE > 11 ? 0.20 : 0;
  const lumBoost = lumDiff > 26 ? 0.18 : 0;
  return {
    dE,
    lumDiff,
    prob: Math.min(0.99, Math.max(0.01, +(base + classBoost + lumBoost).toFixed(3)))
  };
}

/* Miniatura JPEG liviana para evidencia visual auditable */
function makeThumb(cv) {
  try {
    const t = document.createElement('canvas');
    t.width = 160;
    t.height = 120;
    const ctx = t.getContext('2d');
    ctx.fillStyle = '#050d15';
    ctx.fillRect(0, 0, t.width, t.height);
    const scale = Math.min(t.width / cv.width, t.height / cv.height);
    const nw = Math.round(cv.width * scale);
    const nh = Math.round(cv.height * scale);
    ctx.drawImage(cv, Math.round((t.width - nw) / 2), Math.round((t.height - nh) / 2), nw, nh);
    return t.toDataURL('image/jpeg', 0.58);
  } catch (e) {
    return '';
  }
}

/* ================= análisis completo de captura ================= */
async function analyze(cv) {
  const W = cv.width;
  const H = cv.height;
  let preds = [];
  if (model) {
    try {
      preds = await model.detect(cv);
    } catch (e) {}
  }

  const persons = preds
    .filter(p => p.class === 'person' && p.score > 0.35)
    .sort((a, b) => b.bbox[2] * b.bbox[3] - a.bbox[2] * a.bbox[3]);
  const bagB = preds.filter(p => ['backpack', 'handbag', 'suitcase'].includes(p.class) && p.score > 0.38);
  const found = persons.length > 0;
  const noPerson = Boolean(model) && !found;
  const box = found ? persons[0].bbox : [W * 0.25, H * 0.05, W * 0.5, H * 0.9];
  const [x, y, w, h] = box;
  const bust = found && (y + h >= H - 8 || h / w < 1.7);

  let upperRs;
  let lowerR = null;
  let headR;
  let headCropRs;
  if (bust) {
    const topY = Math.max(0, y - h * 0.16);
    headR = [x + w * 0.28, Math.max(0, y - h * 0.05), w * 0.44, h * 0.25];
    headCropRs = [
      [x + w * 0.16, topY, w * 0.68, h * 0.62],
      [x + w * 0.05, Math.max(0, y - h * 0.22), w * 0.90, h * 0.85]
    ];
    upperRs = [
      [x + w * 0.3, y + h * 0.62, w * 0.4, h * 0.33],
      [x + w * 0.03, y + h * 0.6, w * 0.22, h * 0.35],
      [x + w * 0.75, y + h * 0.6, w * 0.22, h * 0.35]
    ];
  } else {
    const topY = Math.max(0, y - h * 0.08);
    headR = [x + w * 0.34, Math.max(0, y - h * 0.02), w * 0.32, h * 0.12];
    headCropRs = [
      [x + w * 0.22, topY, w * 0.56, h * 0.26],
      [x + w * 0.12, Math.max(0, y - h * 0.10), w * 0.76, h * 0.38]
    ];
    upperRs = [
      [x + w * 0.3, y + h * 0.2, w * 0.4, h * 0.28],
      [x + w * 0.05, y + h * 0.22, w * 0.2, h * 0.26],
      [x + w * 0.75, y + h * 0.22, w * 0.2, h * 0.26]
    ];
    lowerR = [x + w * 0.25, y + h * 0.58, w * 0.5, h * 0.3];
  }

  const hat = await detectHat(cv, headCropRs);

  return {
    found,
    noPerson,
    bust,
    count: model ? persons.length : null,
    bags: model ? bagB.length : null,
    bagScore: bagB.length ? +Math.max(...bagB.map(b => b.score)).toFixed(3) : 0,
    bagBoxes: bagB.map(b => b.bbox),
    box,
    // Corrección bug: si el modelo cargó pero NO encontró persona, la confianza es 0 (no 0.85)
    score: found ? persons[0].score : (model ? 0 : null),
    headR,
    head: regionColor(cv, headR),
    hat,
    upperRs,
    lowerR,
    upper: upperRs.map(r => regionColor(cv, r)),
    lower: lowerR ? regionColor(cv, lowerR) : null
  };
}

function drawOverlay(c, a) {
  c.lineWidth = 2;
  c.strokeStyle = a.noPerson ? '#ff5574' : '#42f5a1';
  if (a.noPerson) c.setLineDash([6, 4]);
  c.strokeRect(...a.box);
  c.setLineDash([]);
  if (a.headR) {
    c.strokeStyle = '#b77bff';
    c.strokeRect(...a.headR);
  }
  c.strokeStyle = '#28d7e5';
  a.upperRs.forEach(r => c.strokeRect(...r));
  if (a.lowerR) {
    c.strokeStyle = '#ffbf5b';
    c.strokeRect(...a.lowerR);
  }
  c.strokeStyle = '#ff9a3c';
  a.bagBoxes.forEach(b => c.strokeRect(...b));
}
