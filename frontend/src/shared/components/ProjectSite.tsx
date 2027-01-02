import { t } from '../i18n';
import { Icon } from './Icon';

/** La web del programa, no la de esta instancia. Sin referente: no dice desde dónde se llega. */
export function ProjectSite() {
  return (
    <a
      className="button primary"
      href={t('about.websiteUrl')}
      target="_blank"
      rel="noopener noreferrer"
    >
      <Icon name="external" />
      {t('about.website')}
    </a>
  );
}
