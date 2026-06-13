// Client-only image helpers. Browser canvas APIs only — no dependencies.

const MAX_EDGE = 1280;
const JPEG_QUALITY = 0.8;

/**
 * Compress an image File: resize so the longest edge is <= 1280px and re-encode
 * as JPEG (~0.8 quality). Returns base64 WITHOUT the `data:` prefix, matching
 * what the `analyzeFood` server function expects for `imageBase64`.
 */
export async function compressImage(file: File): Promise<string> {
  const bitmap = await loadImage(file);
  try {
    const { width, height } = scaled(bitmap.width, bitmap.height, MAX_EDGE);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported.");
    ctx.drawImage(bitmap, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    const comma = dataUrl.indexOf(",");
    return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  } finally {
    // Release decoded image memory where supported.
    if ("close" in bitmap && typeof (bitmap as ImageBitmap).close === "function") {
      (bitmap as ImageBitmap).close();
    }
  }
}

function scaled(w: number, h: number, maxEdge: number): { width: number; height: number } {
  const longest = Math.max(w, h);
  if (longest <= maxEdge || longest === 0) return { width: w, height: h };
  const ratio = maxEdge / longest;
  return { width: Math.round(w * ratio), height: Math.round(h * ratio) };
}

/** Decode a File into something drawable, preferring createImageBitmap. */
async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // fall through to <img> decode (e.g. unsupported format)
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not read this image."));
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
