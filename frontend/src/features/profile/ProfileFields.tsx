import { Emojified } from '../../shared/emoji/Emojified';
import { RemoteHtml } from '../../shared/components/RemoteHtml';
import { t } from '../../shared/i18n';

interface Field {
  name: string;
  value?: string;
  /** HTML saneado por el servidor. */
  valueHtml?: string;
  verifiedAt?: string | null;
}

export function ProfileFields({ fields }: { fields: Field[] }) {
  if (!fields.length) return null;
  return (
    <dl className="fields">
      {fields.map((field, i) => (
        <div key={i}>
          <dt>
            {field.valueHtml === undefined ? <Emojified text={field.name} /> : field.name}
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
