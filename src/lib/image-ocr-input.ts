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

const imageInputErrors = {
  size: ['12 MB 이하의 PNG 또는 JPG를 선택하세요.', 'Choose a PNG or JPG image up to 12 MiB.'],
  rotation: ['지원하는 회전 각도를 선택하세요.', 'Choose a supported rotation angle.'],
  bounds: ['최대 1,600만 화소, 가로·세로 각각 8,192픽셀 이내의 이미지를 선택하세요.', 'Choose an image up to 16 megapixels and 8,192 pixels on either side.'],
  type: ['정상적으로 열리는 PNG 또는 JPG 이미지를 선택하세요.', 'Choose a valid PNG or JPG image.'],
  decodedBounds: ['이미지 크기가 너무 큽니다. 더 작은 파일을 선택하세요.', 'The image is too large. Choose a smaller file.'],
} as const;

export class ImageInputError extends Error {
  constructor(readonly code: keyof typeof imageInputErrors) {
    super(imageInputErrors[code][0]);
  }

  localized(locale: 'ko' | 'en') {
    return imageInputErrors[this.code][locale === 'en' ? 1 : 0];
  }
}

export function imageOcrType(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  for (const format of ['png', 'jpeg'] as const) {
    const size = rasterSize(format, view, view.byteLength);
    if (!size) continue;
    const [w, h] = size;
    if (!w || !h || w > IMAGE_OCR_MAX_SIDE || h > IMAGE_OCR_MAX_SIDE || w * h > IMAGE_OCR_MAX_PIXELS) {
      throw new ImageInputError('bounds');
    }
    return `image/${format}`;
  }
  throw new ImageInputError('type');
}

export function imageOcrName(name: string) {
  const base = name.replace(/\.[^.]*$/, '').replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').trim();
  return `${Array.from(base).slice(0, 96).join('') || 'image'}-ocr.md`;
}
