import { rasterSize } from './embedded-raster';

export const IMAGE_OCR_MAX_BYTES = 12 * 1024 * 1024;
export const IMAGE_OCR_MAX_PIXELS = 16_000_000;
export const IMAGE_OCR_MAX_SIDE = 8192;
export const IMAGE_OCR_ACCEPT = '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp';

export type ImageInputSource = 'file' | 'paste' | 'drop';

export function transferImage(data: Pick<DataTransfer, 'files'>): File | undefined {
  // A local raster is the only supported payload. Do not read HTML or URLs.
  if (data.files.length !== 1) return;
  const file = data.files[0];
  if (file && (['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
    || (['', 'application/octet-stream'].includes(file.type) && /\.(png|jpe?g|webp)$/i.test(file.name)))) return file;
}

const clipboardRasterTypes = [
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
] as const;

// Only called from the user's paste button. ClipboardItem payloads can be lazy;
// check for superseding input before asking the browser for image bytes.
export async function readClipboardImage(clipboard: Pick<Clipboard, 'read'>, signal: AbortSignal): Promise<File | undefined> {
  signal.throwIfAborted();
  const items = await clipboard.read();
  signal.throwIfAborted();
  if (items.length !== 1) return;
  const item = items[0];
  const format = clipboardRasterTypes.find(([mime]) => item.types.includes(mime));
  if (!format) return;
  const [mime, extension] = format;
  const blob = await item.getType(mime);
  signal.throwIfAborted();
  if (!blob.size || blob.size > IMAGE_OCR_MAX_BYTES) throw new ImageInputError('size');
  return new File([blob], 'clipboard-image.' + extension, { type: mime });
}

// Metadata is used only for choosing guidance after rejection, never to allow decoding.
export function suggestsHeifPhoto(file: Pick<File, 'name' | 'type'>) {
  return /^image\/hei[cf](?:-sequence)?$/i.test(file.type)
    || (['', 'application/octet-stream'].includes(file.type) && /\.hei[cf]$/i.test(file.name));
}

const imageInputErrors = {
  heif: ['HEIC·HEIF는 직접 열 수 없습니다. 기기에서 JPEG 복사본으로 내보낸 뒤 다시 선택하세요. 이전 결과는 그대로입니다.', 'HEIC and HEIF cannot be opened directly. Export a JPEG copy on your device, then choose it here. Any previous result is unchanged.'],
  size: ['12 MB 이하의 PNG·JPG·정지 WebP 이미지를 선택하세요.', 'Choose a PNG, JPG, or still WebP image up to 12 MiB.'],
  rotation: ['지원하는 회전 각도를 선택하세요.', 'Choose a supported rotation angle.'],
  bounds: ['최대 1,600만 화소, 가로·세로 각각 8,192픽셀 이내의 이미지를 선택하세요.', 'Choose an image up to 16 megapixels and 8,192 pixels on either side.'],
  type: ['정상적으로 열리는 PNG·JPG·정지 WebP 이미지를 선택하세요.', 'Choose a valid PNG, JPG, or still WebP image.'],
  animated: ['움직이는 WebP는 지원하지 않습니다. 필요한 장면을 정지 이미지로 저장해 다시 선택하세요.', 'Animated WebP is not supported. Save the frame you want as a still image and try again.'],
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

// Check the canvas and the actual bitstream header independently before the
// browser has to decode an image. This tool deliberately reads one still frame.
// https://developers.google.com/speed/webp/docs/riff_container
function stillWebpSize(view: DataView): [number, number] | undefined {
  const end = view.byteLength;
  if (end < 26 || view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250
    || view.getUint32(4, true) !== end - 8) return;
  let canvas: [number, number] | undefined;
  let image: [number, number] | undefined;
  let count = 0;
  for (let at = 12; at < end;) {
    if (++count > 256 || at + 8 > end) return;
    const tag = view.getUint32(at);
    const n = view.getUint32(at + 4, true);
    const body = at + 8;
    const next = body + n + (n % 2);
    if (next > end || (n % 2 && view.getUint8(next - 1) !== 0)) return;
    switch (tag) {
      case 0x56503858: { // VP8X
        if (at !== 12 || n !== 10) return;
        const flags = view.getUint32(body);
        if (flags & 0x02000000) throw new ImageInputError('animated');
        if (flags & 0xc1ffffff) return;
        canvas = [1 + (view.getUint32(body + 3, true) >>> 8),
          1 + (view.getUint32(body + 6, true) >>> 8)];
        break;
      }
      case 0x414e494d: // ANIM
      case 0x414e4d46: // ANMF
        throw new ImageInputError('animated');
      case 0x56503820: // VP8 (lossy keyframe)
        if (image || n < 10 || (view.getUint8(body) & 1) !== 0
          || view.getUint8(body + 3) !== 0x9d || view.getUint16(body + 4) !== 0x012a) return;
        image = [view.getUint16(body + 6, true) & 0x3fff, view.getUint16(body + 8, true) & 0x3fff];
        break;
      case 0x5650384c: { // VP8L (lossless)
        if (image || n < 5 || view.getUint8(body) !== 0x2f) return;
        const bits = view.getUint32(body + 1, true);
        if (bits >>> 29) return;
        image = [1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff)];
        break;
      }
    }
    at = next;
  }
  if (image && (!canvas || (image[0] === canvas[0] && image[1] === canvas[1]))) return image;
}

export function imageOcrType(buffer: ArrayBuffer) {
  const view = new DataView(buffer);
  for (const format of ['png', 'jpeg', 'webp'] as const) {
    const size = format === 'webp' ? stillWebpSize(view) : rasterSize(format, view, view.byteLength);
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
