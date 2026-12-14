import { imageOcrType, ImageInputError, IMAGE_OCR_MAX_BYTES, IMAGE_OCR_MAX_PIXELS, IMAGE_OCR_MAX_SIDE } from './image-ocr-input';
import { ocrClient, ScanWorkerError, type OcrLanguage } from './local-ocr-worker';
import { scanRasterScale } from './pdf-scan-output';

export function describeImageOcrError(error: unknown, locale: 'ko' | 'en' = 'ko') {
  if (error instanceof ImageInputError) return error.localized(locale);
  if (error instanceof ScanWorkerError) return locale === 'en'
    ? 'Could not start OCR. Check your internet connection and try again.'
    : '인식 도구를 실행하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  return locale === 'en'
    ? 'Could not read the image. Make sure the original opens, or try a smaller PNG, JPG, or still WebP.'
    : '이미지를 읽지 못했습니다. 원본이 열리는지 확인하거나 더 작은 PNG·JPG·정지 WebP로 저장해 다시 시도해 주세요.';
}

type ImageRotation = 0 | 90 | 180 | 270;

async function rasterImage(file: File, rotation: ImageRotation, signal: AbortSignal, preview = false) {
  signal.throwIfAborted();
  if (!file.size || file.size > IMAGE_OCR_MAX_BYTES) throw new ImageInputError('size');
  if (![0, 90, 180, 270].includes(rotation)) throw new ImageInputError('rotation');
  const bytes = await file.arrayBuffer();
  signal.throwIfAborted();
  const type = imageOcrType(bytes);
  // Decode only a whitelisted raster type after inspecting its encoded bounds.
  const image = await createImageBitmap(new Blob([bytes], { type }));
  const canvas = document.createElement('canvas');
  try {
    signal.throwIfAborted();
    const { width, height } = image;
    const scale = scanRasterScale(width, height);
    if (!scale || width > IMAGE_OCR_MAX_SIDE || height > IMAGE_OCR_MAX_SIDE || width * height > IMAGE_OCR_MAX_PIXELS) {
      throw new ImageInputError('decodedBounds');
    }
    const rasterScale = preview ? Math.min(scale, 480 / Math.max(width, height)) : scale;
    const w = preview ? Math.max(1, Math.floor(width * rasterScale)) : Math.floor(width * rasterScale);
    const h = preview ? Math.max(1, Math.floor(height * rasterScale)) : Math.floor(height * rasterScale);
    const swap = rotation === 90 || rotation === 270;
    canvas.width = swap ? h : w;
    canvas.height = swap ? w : h;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rotation * (Math.PI / 180));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    image.close();
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Raster unavailable')), 'image/png');
    });
    signal.throwIfAborted();
    return { png, width: canvas.width, height: canvas.height };
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}

export function previewOcrImage(file: File, signal: AbortSignal) {
  return rasterImage(file, 0, signal, true);
}

export async function recognizeImage(file: File, rotation: ImageRotation, language: OcrLanguage, signal: AbortSignal, stages: { onPreparing: () => void; onRecognizing: () => void }) {
  const { png } = await rasterImage(file, rotation, signal);
  signal.throwIfAborted();
  stages.onPreparing();
  const engine = ocrClient(signal, language);
  try {
    const result = await engine.recognize(png, stages.onRecognizing);
    signal.throwIfAborted();
    return { ...result, text: result.text.replace(/\r\n?/g, '\n').replace(/[\u0000\u000b\u000c]/g, '').trim() };
  } finally {
    engine.close();
  }
}
