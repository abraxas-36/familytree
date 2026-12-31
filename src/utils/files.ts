import type { FamilyFile, FileKind } from '@/types/family';
import { t } from './language';
import type { Store } from './store';

export const MAX_FILE_BYTES = 32 * 1024 * 1024;

/** Extension to media type. Nothing here can run as a page, so files are safe to serve from the app. */
export const FILE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown',
};

const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,.gif';
export const acceptFor = (kind: FileKind) => (kind === 'photo' ? IMAGE_ACCEPT : `${IMAGE_ACCEPT},.pdf,.txt,.csv,.md`);
export const isImage = (file: { type: string }) => file.type.startsWith('image/');

/** Scales an image down to a JPEG. Portraits are cropped square, a little above the middle, where faces are. */
export async function shrink(source: Blob, size: number, square = false): Promise<Blob> {
  const image = await createImageBitmap(source).catch(() => {
    throw new Error(t('the picture could not be read'));
  });
  const side = Math.min(image.width, image.height);
  const [w, h] = square ? [side, side] : [image.width, image.height];
  const scale = Math.min(1, size / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, (image.width - w) / 2, (image.height - h) / 4, w, h, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error(t('the picture could not be read')))), 'image/jpeg', 0.85));
}

export const makePortrait = async (store: Store, image: Blob) => store.upload(await shrink(image, 640, true), 'image/jpeg');

export async function uploadFile(store: Store, file: File, kind: FileKind, wantPortrait: boolean) {
  const type = FILE_TYPES[file.name.split('.').pop()!.toLowerCase()];
  if (!type || (kind === 'photo' && !type.startsWith('image/'))) {
    throw new Error(t(kind === 'photo' ? 'use a JPEG, PNG, WebP or GIF picture' : 'use a PDF, a picture or a text file'));
  }
  if (file.size > MAX_FILE_BYTES) throw new Error(t('it is over the 32 MB limit'));

  const thumbnail = type.startsWith('image/') ? await shrink(file, 480) : null;
  const uploaded: string[] = [];
  const upload = async (blob: Blob, as: string) => {
    const id = await store.upload(blob, as);
    uploaded.push(id);
    return id;
  };
  try {
    const entry: FamilyFile = {
      id: await upload(file, type),
      kind, type, size: file.size, date: '',
      title: file.name.replace(/\.[^.]+$/, '').replace(/_+/g, ' '),
    };
    if (thumbnail) entry.thumb = await upload(thumbnail, 'image/jpeg');
    const portrait = wantPortrait && thumbnail ? await upload(await shrink(file, 640, true), 'image/jpeg') : undefined;
    return { entry, portrait, uploaded };
  } catch (error) {
    await store.remove(uploaded);
    throw error;
  }
}
