import { MAX_IMAGE_BYTES, toWebp } from '../../../shared/images/webp.ts';
import type { AvatarProcessor } from '../domain/ports.ts';

export const AVATAR_MAX_BYTES = MAX_IMAGE_BYTES;
const SIZE = 400;

export const sharpAvatarProcessor: AvatarProcessor = {
  async process(input) {
    const size = { width: SIZE, height: SIZE, fit: 'cover' } as const;
    const { data } = await toWebp(input, size, { animated: true });
    return { contentType: 'image/webp', data };
  },
};

export const sharpHeaderProcessor: AvatarProcessor = {
  async process(input) {
    const size = { width: 1500, height: 500, fit: 'cover' } as const;
    const { data } = await toWebp(input, size, { animated: true });
    return { contentType: 'image/webp', data };
  },
};
