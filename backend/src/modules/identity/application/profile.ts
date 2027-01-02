import {
  BIO_MAX_LENGTH,
  DISPLAY_NAME_MAX_LENGTH,
  InvalidInputError,
  MAX_PROFILE_FIELDS,
  PROFILE_FIELD_MAX_LENGTH,
} from '../domain/account.ts';
import type {
  AccountRepository,
  AvatarProcessor,
  AvatarRepository,
  LinkVerifier,
  ProfileChanges,
  ProfilePublisher,
} from '../domain/ports.ts';

export function profileUseCases(deps: {
  accounts: AccountRepository;
  avatars: AvatarRepository;
  processor: AvatarProcessor;
  headers: AvatarRepository;
  headerProcessor: AvatarProcessor;
  publisher?: ProfilePublisher;
  verifyLink?: LinkVerifier;
}) {
  const { accounts, avatars, processor, headers, headerProcessor, publisher } = deps;

  async function checkedFields(input: { name: string; value: string }[]) {
    const fields = input
      .map(({ name, value }) => ({ name: name.trim(), value: value.trim() }))
      .filter((field) => field.name && field.value);
    const tooLong = (text: string) => [...text].length > PROFILE_FIELD_MAX_LENGTH;
    if (fields.length > MAX_PROFILE_FIELDS) {
      throw new InvalidInputError(
        `Máximo ${MAX_PROFILE_FIELDS} campos.`,
        'too_many_fields',
        { max: MAX_PROFILE_FIELDS },
      );
    }
    if (fields.some((field) => tooLong(field.name) || tooLong(field.value))) {
      throw new InvalidInputError(
        `Cada campo admite ${PROFILE_FIELD_MAX_LENGTH} caracteres.`,
        'field_too_long',
        { max: PROFILE_FIELD_MAX_LENGTH },
      );
    }
    return Promise.all(
      fields.map(async (field) => {
        const verified =
          /^https?:\/\/\S+$/i.test(field.value) &&
          ((await deps.verifyLink?.(field.value)) ?? false);
        return { ...field, verifiedAt: verified ? new Date().toISOString() : null };
      }),
    );
  }
  return {
    /** El perfil tal como se publica. */
    async getPublic() {
      const found = await accounts.findProfile();
      if (!found) return null;
      const { username, displayName, bio, avatarUpdatedAt } = found;
      const { manuallyApprovesFollowers, fields, headerUpdatedAt, quotePolicy } = found;
      return {
        fields,
        headerUrl: headerUpdatedAt ? `/api/header?v=${headerUpdatedAt.getTime()}` : null,
        username,
        displayName,
        bio,
        manuallyApprovesFollowers,
        quotePolicy,
        avatarUrl: avatarUpdatedAt ? `/api/avatar?v=${avatarUpdatedAt.getTime()}` : null,
      };
    },
    find: () => accounts.findProfile(),
    getAvatar: () => avatars.find(),
    getHeader: () => headers.find(),

    async setHeader(accountId: string, input: Uint8Array): Promise<void> {
      const { contentType, data } = await headerProcessor.process(input);
      await headers.save(accountId, contentType, data);
      await publisher?.profileChanged();
    },
    async removeHeader(accountId: string): Promise<void> {
      await headers.delete(accountId);
      await publisher?.profileChanged();
    },

    async update(accountId: string, changes: ProfileChanges): Promise<void> {
      const { manuallyApprovesFollowers, quotePolicy } = changes;
      const displayName = changes.displayName?.trim();
      const bio = changes.bio?.trim();
      if (
        displayName !== undefined &&
        [...displayName].length > DISPLAY_NAME_MAX_LENGTH
      ) {
        throw new InvalidInputError(
          `El nombre admite ${DISPLAY_NAME_MAX_LENGTH} caracteres.`,
          'name_too_long',
          { max: DISPLAY_NAME_MAX_LENGTH },
        );
      }
      if (bio !== undefined && [...bio].length > BIO_MAX_LENGTH) {
        throw new InvalidInputError(
          `La biografía admite ${BIO_MAX_LENGTH} caracteres.`,
          'bio_too_long',
          { max: BIO_MAX_LENGTH },
        );
      }
      const fields = changes.fields && (await checkedFields(changes.fields));
      await accounts.updateProfile(accountId, {
        ...(fields && { fields }),
        ...(displayName !== undefined && { displayName }),
        ...(bio !== undefined && { bio }),
        ...(manuallyApprovesFollowers !== undefined && { manuallyApprovesFollowers }),
        ...(quotePolicy !== undefined && { quotePolicy }),
      });
      await publisher?.profileChanged();
    },

    async setAvatar(accountId: string, input: Uint8Array): Promise<void> {
      const { contentType, data } = await processor.process(input);
      await avatars.save(accountId, contentType, data);
      await publisher?.profileChanged();
    },
    async removeAvatar(accountId: string): Promise<void> {
      await avatars.delete(accountId);
      await publisher?.profileChanged();
    },
  };
}
