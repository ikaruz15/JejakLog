import { formatWibTimestamp } from './dateWib';

export const MAX_IMAGE_WIDTH = 1280;
export const JPEG_QUALITY = 0.75;

export interface WatermarkedImageResult {
  dataUrl: string;
  blob: Blob;
  width: number;
  height: number;
  sizeBytes: number;
  capturedAtWib: string;
  capturedAtIso: string;
  stampedLocationText: string;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) return 0;
  const base64 = dataUrl.slice(commaIndex + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar untuk diproses.'));
    img.src = src;
  });
}

function truncateLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  const ellipsis = '…';
  let truncated = text;
  while (truncated.length > 0 && ctx.measureText(truncated + ellipsis).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return truncated.trimEnd() + ellipsis;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal mengonversi gambar ke JPEG.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Resizes an image proportionally (max width 1280px), renders a dark translucent
 * bottom watermark bar with 3 crisp white lines:
 *   1. Nama Kegiatan
 *   2. Tanggal & Jam WIB (DD/MM/YYYY HH:mm:ss WIB)
 *   3. Lokasi (label + koordinat, atau "Lokasi tidak tersedia")
 * Compresses output to JPEG quality 0.75 and returns both preview dataUrl and upload Blob.
 */
export async function renderWatermarkedJpeg(
  source: Blob | File | string,
  activityName: string,
  capturedAt: Date = new Date(),
  locationText: string = 'Lokasi tidak tersedia'
): Promise<WatermarkedImageResult> {
  const isObjectUrl = typeof source !== 'string';
  const objectUrl = isObjectUrl ? URL.createObjectURL(source) : source;

  try {
    const img = await loadImageElement(objectUrl);

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;

    if (!naturalWidth || !naturalHeight) {
      throw new Error('Dimensi gambar tidak valid.');
    }

    const scale = naturalWidth > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / naturalWidth : 1;
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung pemrosesan canvas.');
    }

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const capturedAtWib = formatWibTimestamp(capturedAt);
    const line1 = activityName.trim() || 'Kegiatan Belum Bernama';
    const line2 = capturedAtWib;
    const line3 = locationText.trim() || 'Lokasi tidak tersedia';

    // Proportional sizing relative to width (crisp on phone previews & A4 PDF prints)
    const padX = Math.round(Math.max(14, targetWidth * 0.025));
    const padY = Math.round(Math.max(12, targetWidth * 0.017));
    const fontSizeTitle = Math.round(Math.max(15, targetWidth * 0.026));
    const fontSizeTime = Math.round(Math.max(12, targetWidth * 0.020));
    const fontSizeLoc = Math.round(Math.max(12, targetWidth * 0.019));
    const lineGap = Math.round(Math.max(5, fontSizeTitle * 0.25));

    const barHeight = padY * 2 + fontSizeTitle + lineGap + fontSizeTime + lineGap + fontSizeLoc;
    const barY = targetHeight - barHeight;

    // Dark semi-transparent bar across bottom
    ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
    ctx.fillRect(0, barY, targetWidth, barHeight);

    // Subtle crisp top hairline for high contrast
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.fillRect(0, barY, targetWidth, Math.max(1, Math.round(targetWidth * 0.0015)));

    const maxTextWidth = targetWidth - padX * 2;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    let cursorY = barY + padY;

    // Baris 1: Nama Kegiatan
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 ${fontSizeTitle}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    ctx.fillText(truncateLine(ctx, line1, maxTextWidth), padX, cursorY);
    cursorY += fontSizeTitle + lineGap;

    // Baris 2: Tanggal & Jam WIB
    ctx.fillStyle = 'rgba(241, 245, 249, 0.96)';
    ctx.font = `500 ${fontSizeTime}px "IBM Plex Mono", ui-monospace, Menlo, monospace`;
    ctx.fillText(truncateLine(ctx, line2, maxTextWidth), padX, cursorY);
    cursorY += fontSizeTime + lineGap;

    // Baris 3: Lokasi
    ctx.fillStyle = 'rgba(226, 232, 240, 0.94)';
    ctx.font = `400 ${fontSizeLoc}px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif`;
    ctx.fillText(truncateLine(ctx, line3, maxTextWidth), padX, cursorY);

    const blob = await canvasToJpegBlob(canvas, JPEG_QUALITY);
    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const sizeBytes = blob.size || estimateDataUrlBytes(dataUrl);

    return {
      dataUrl,
      blob,
      width: targetWidth,
      height: targetHeight,
      sizeBytes,
      capturedAtWib,
      capturedAtIso: capturedAt.toISOString(),
      stampedLocationText: line3,
    };
  } finally {
    if (isObjectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

/**
 * Captures the current frame from a live HTMLVideoElement into a JPEG Blob.
 */
export function captureVideoFrameAsBlob(video: HTMLVideoElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      reject(new Error('Stream kamera belum siap.'));
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Gagal mengambil frame kamera.'));
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal mengonversi tangkapan kamera.'));
        }
      },
      'image/jpeg',
      0.92
    );
  });
}

/**
 * Converts a legacy base64 data URL into a Blob for Storage migration.
 */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return await response.blob();
}
