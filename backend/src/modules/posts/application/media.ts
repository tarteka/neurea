import { InvalidInputError } from '../../../shared/domain/errors.ts';
import {
  type AvCleaner,
  type ImageProcessor,
  MAX_AV_BYTES,
  MAX_PENDING_UPLOADS,
  type MediaRepository,
  sniffAudioVideo,
} from '../domain/media.ts';

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;

export function mediaUseCases(deps: {
  media: MediaRepository;
  process: ImageProcessor;
  clean: AvCleaner;
}) {
  const { media } = deps;

  /** Nada se guarda con sus metadatos: pueden decir dónde y con qué se grabó. */
  async function prepare(input: Uint8Array) {
    const mediaType = sniffAudioVideo(input);
    if (!mediaType) {
      return { ...(await deps.process(input)), mediaType: 'image/webp' };
    }
    if (input.byteLength > MAX_AV_BYTES) {
      throw new InvalidInputError(
        'El audio o vídeo no puede superar 40 MB.',
        'av_too_big',
      );
    }
    const data = await deps.clean(input, mediaType);
    return { data, width: 0, height: 0, mediaType };
  }

  return {
    async upload(accountId: string, input: Uint8Array) {
      await media.removePending(new Date(Date.now() - PENDING_TTL_MS));
      if ((await media.countPending()) >= MAX_PENDING_UPLOADS) {
        throw new InvalidInputError(
          'Demasiados archivos subidos sin publicar.',
          'too_many_uploads',
        );
      }
      const { id, width, height, mediaType } = await media.insert({
        accountId,
        ...(await prepare(input)),
      });
      return { id, width, height, mediaType };
    },
    /** Solo se sirven los que forman parte de una publicación. */
    async published(id: string) {
      const found = await media.find(id);
      return found?.postId ? found : null;
    },
    read: media.read.bind(media),
  };
}
