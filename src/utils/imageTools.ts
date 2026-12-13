const cutoutCache = new Map<string, string>();

/**
 * Removes solid light/white exterior background from an image using a border flood-fill
 * algorithm on an offscreen HTML5 Canvas, leaving interior white garments untouched
 * and applying soft alpha feathering at the silhouette edges.
 */
export async function removeExteriorBackgroundToPng(
  imageSrc: string,
  options: { tolerance?: number; maxHeight?: number } = {}
): Promise<string> {
  const tolerance = options.tolerance ?? 28; // 0..100
  const maxHeight = options.maxHeight ?? 520;
  const cacheKey = `${imageSrc}::${tolerance}::${maxHeight}`;

  const cached = cutoutCache.get(cacheKey);
  if (cached) return cached;

  const img = await loadImageElement(imageSrc);
  const scale = img.naturalHeight > maxHeight ? maxHeight / img.naturalHeight : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return imageSrc;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Sample 4 corner pixels to determine background color automatically
  const corners = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let opaqueCorners = 0;
  for (const idx of corners) {
    if (data[idx + 3] > 20) {
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
      opaqueCorners++;
    }
  }

  // Already transparent PNG corners -> return directly
  if (opaqueCorners === 0) {
    cutoutCache.set(cacheKey, imageSrc);
    return imageSrc;
  }

  bgR /= opaqueCorners;
  bgG /= opaqueCorners;
  bgB /= opaqueCorners;

  const maxDist = (tolerance / 100) * 180 + 18;
  const featherDist = maxDist + 26;

  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const colorDist = (pixelIdx: number): number => {
    const i = pixelIdx * 4;
    if (data[i + 3] < 20) return 0;
    const dr = data[i] - bgR;
    const dg = data[i + 1] - bgG;
    const db = data[i + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const enqueue = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    if (colorDist(p) <= maxDist) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x, 0);
    enqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueue(0, y);
    enqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    data[p * 4 + 3] = 0;

    if (x > 0) enqueue(x - 1, y);
    if (x < w - 1) enqueue(x + 1, y);
    if (y > 0) enqueue(x, y - 1);
    if (y < h - 1) enqueue(x, y + 1);
  }

  // Soft 1-px anti-aliasing along boundary
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (visited[p]) continue;
      if (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w]) {
        const dist = colorDist(p);
        if (dist < featherDist) {
          const factor = Math.max(0, Math.min(1, (dist - maxDist * 0.65) / (featherDist - maxDist * 0.65)));
          data[p * 4 + 3] = Math.round(data[p * 4 + 3] * factor);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Tightly crop transparent padding while preserving full figure top-to-bottom
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  let outputUrl: string;
  if (maxX > minX && maxY > minY) {
    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
    const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = cw;
    outCanvas.height = ch;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) {
      outCtx.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
      outputUrl = outCanvas.toDataURL('image/png');
    } else {
      outputUrl = canvas.toDataURL('image/png');
    }
  } else {
    outputUrl = canvas.toDataURL('image/png');
  }

  cutoutCache.set(cacheKey, outputUrl);
  return outputUrl;
}

export async function fileToResizedDataUrl(file: File, maxDim = 640): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(rawUrl);
  const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر تحميل الصورة.'));
    img.src = src;
  });
}
