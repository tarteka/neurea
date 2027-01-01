import {
  type AboutSettings,
  DEFAULTS,
  normalizeAbout,
  type InstanceSettings,
  normalizeDescription,
  normalizeName,
  type SettingsRepository,
} from '../domain/settings.ts';

export function instanceUseCases(deps: {
  settings: SettingsRepository;
  processLogo: (input: Uint8Array) => Promise<Uint8Array>;
}) {
  const { settings } = deps;
  const get = async (): Promise<InstanceSettings> =>
    (await settings.find()) ?? { ...DEFAULTS, logo: null };

  return {
    get,
    update(changes: {
      name: string;
      description: string;
      maxPostLength?: number | undefined;
    }) {
      const { maxPostLength } = changes;
      return settings.save({
        ...(maxPostLength !== undefined && { maxPostLength }),
        name: normalizeName(changes.name),
        description: normalizeDescription(changes.description),
      });
    },
    async setLogo(input: Uint8Array) {
      const data = await deps.processLogo(input);
      await settings.save({ logo: { data, updatedAt: new Date() } });
    },
    setAbout: (about: AboutSettings) => settings.save(normalizeAbout(about)),
    removeLogo: () => settings.save({ logo: null }),
    setHideBots: (hideBots: boolean) => settings.save({ hideBots }),
    setRetentionDays: (retentionDays: number) => settings.save({ retentionDays }),
  };
}
