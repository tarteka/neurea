import { Emojified } from '../../shared/emoji/Emojified';
import { RemoteHtml } from '../../shared/components/RemoteHtml';
import type { CustomEmoji } from '../../shared/emoji/context';
import { t } from '../../shared/i18n';

interface Field {
  name: string;
  value?: string;
  /** HTML saneado por el servidor. */
  valueHtml?: string;
  verifiedAt?: string | null;
}

export function ProfileFields({
  fields,
  emojis,
}: {
  fields: Field[];
  /** Los de otro servidor, para los nombres de sus campos. */
  emojis?: CustomEmoji[];
}) {
  if (!fields.length) return null;
  return (
    <dl className="fields">
      {fields.map((field, i) => (
        <div key={i}>
          <dt>
            <Emojified
              text={field.name}
              emojis={field.valueHtml === undefined ? undefined : (emojis ?? [])}
            />
          </dt>
          <dd className={field.verifiedAt ? 'verified' : undefined}>
            {field.valueHtml !== undefined ? (
              <RemoteHtml html={field.valueHtml} />
            ) : /^https?:\/\//i.test(field.value ?? '') ? (
              <a href={field.value} rel="me noopener noreferrer" target="_blank">
                {field.value}
              </a>
            ) : (
              <Emojified text={field.value ?? ''} />
            )}
            {field.verifiedAt && (
              <span title={t('profile.verifiedHint')}> ✓ {t('profile.verified')}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
