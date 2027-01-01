import { RemoteHtml } from '../../shared/components/RemoteHtml';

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
          <dt>{field.name}</dt>
          <dd className={field.verifiedAt ? 'verified' : undefined}>
            {field.valueHtml !== undefined ? (
              <RemoteHtml html={field.valueHtml} />
            ) : /^https?:\/\//i.test(field.value ?? '') ? (
              <a href={field.value} rel="me noopener noreferrer" target="_blank">
                {field.value}
              </a>
            ) : (
              field.value
            )}
            {field.verifiedAt && (
              <span title="Esta página enlaza a tu perfil"> ✓ verificado</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
