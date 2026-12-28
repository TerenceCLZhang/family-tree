import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { PHOTOS_DIR } from './data';
import type { Person } from './types';

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

export function savePhotoFromDataUrl(dataUrl: unknown): { url: string } | { error: string } {
  if (typeof dataUrl !== 'string') {
    return { error: 'dataUrl must be a string' };
  }

  const match = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUrl.trim());
  if (!match) {
    return { error: 'dataUrl must be a base64 image data URL' };
  }

  const ext = MIME_TO_EXT[match[1].toLowerCase()];
  if (!ext) {
    return { error: 'Unsupported image type. Use PNG, JPEG, WebP, or GIF.' };
  }

  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buffer.length === 0) {
    return { error: 'Image data is empty' };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { error: 'Image is too large (max 5 MB)' };
  }

  fs.mkdirSync(PHOTOS_DIR, { recursive: true });
  const filename = `${randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(PHOTOS_DIR, filename), buffer);
  return { url: `/api/photos/${filename}` };
}

export function deletePhotoIfUnused(photoUrl: string, people: Person[]): void {
  if (!photoUrl.startsWith('/api/photos/')) return;
  if (people.some((person) => person.photoUrl === photoUrl)) return;

  const filename = path.basename(photoUrl);
  if (!filename) return;

  try {
    const filePath = path.join(PHOTOS_DIR, filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup failures; the person record is already updated.
  }
}
