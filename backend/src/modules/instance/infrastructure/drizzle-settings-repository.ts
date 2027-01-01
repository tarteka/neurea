import type { Database } from '../../../shared/db/client.ts';
import { DEFAULTS, type SettingsRepository } from '../domain/settings.ts';
import { instanceSettings } from './instance.schema.ts';

export function drizzleSettingsRepository(db: Database): SettingsRepository {
  return {
    async find() {
      const [row] = await db.select().from(instanceSettings);
      if (!row) return null;
      const { name, description, retentionDays, maxPostLength, logo, logoUpdatedAt } =
        row;
      return {
        name,
        description,
        retentionDays,
        maxPostLength,
        hideBots: row.hideBots,
        about: row.about,
        rules: row.rules,
        contactEmail: row.contactEmail,
        showModeration: row.showModeration,
        logo: logo && logoUpdatedAt ? { data: logo, updatedAt: logoUpdatedAt } : null,
      };
    },
    async save({ logo, ...changes }) {
      const values = {
        ...changes,
        ...(logo !== undefined && {
          logo: logo?.data ?? null,
          logoUpdatedAt: logo?.updatedAt ?? null,
        }),
      };
      await db
        .insert(instanceSettings)
        .values({ ...DEFAULTS, ...values, id: 1 })
        .onConflictDoUpdate({ target: instanceSettings.id, set: values });
    },
  };
}
