import { MAX_IMAGE_BYTES, toWebp } from '../../../shared/images/webp.ts';
import type { AvatarProcessor } from '../domain/ports.ts';

export const AVATAR_MAX_BYTES = MAX_IMAGE_BYTES;
const SIZE = 400;

export const sharpAvatarProcessor: AvatarProcessor = {
  async process(input) {
    const { data } = await toWebp(input, { width: SIZE, height: SIZE, fit: 'cover' });
    return { contentType: 'image/webp', data };
  },
};

export const sharpHeaderProcessor: AvatarProcessor = {
  async process(input) {
    const { data } = await toWebp(input, { width: 1500, height: 500, fit: 'cover' });
    return { contentType: 'image/webp', data };
  },
};
