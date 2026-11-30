import { rasterSize } from './embedded-raster';

export const IMAGE_OCR_MAX_BYTES = 12 * 1024 * 1024;
export const IMAGE_OCR_MAX_PIXELS = 16_000_000;
export const IMAGE_OCR_MAX_SIDE = 8192;
export const IMAGE_OCR_ACCEPT = '.png,.jpg,.jpeg,image/png,image/jpeg';

export type ImageInputSource = 'file' | 'paste' | 'drop';

export function transferImage(data: Pick<DataTransfer, 'files'>): File | undefined {
  // A local raster is the only supported payload. Do not read HTML or URLs.
  if (data.files.length !== 1) return;
  const file = data.files[0];
  if (file && (['image/png', 'image/jpeg'].includes(file.type)
    || (['', 'application/octet-stream'].includes(file.type) && /\.(png|jpe?g)$/i.test(file.name)))) return file;
}

export class ImageInputError extends Error {}

export function imageOcrType(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  for (const format of ['png', 'jpeg'] as const) {
    const size = rasterSize(format, view, view.byteLength);
    if (!size) continue;
    const [w, h] = size;
    if (!w || !h || w > IMAGE_OCR_MAX_SIDE || h > IMAGE_OCR_MAX_SIDE || w * h > IMAGE_OCR_MAX_PIXELS) {
      throw new ImageInputError('최대 1,600만 화소, 가로·세로 각각 8,192픽셀 이내의 이미지를 선택하세요.');
    }
    return `image/${format}`;
  }
  throw new ImageInputError('정상적으로 열리는 PNG 또는 JPG 이미지를 선택하세요.');
}

export function imageOcrName(name: string) {
  const base = name.replace(/\.[^.]*$/, '').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').trim();
  return `${Array.from(base).slice(0, 96).join('') || 'image'}-ocr.md`;
}
