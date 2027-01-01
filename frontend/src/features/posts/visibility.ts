import type { Visibility } from './api';
import { t } from '../../shared/i18n';

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  public: t('visibility.public'),
  unlisted: t('visibility.unlisted'),
  followers: t('visibility.followers'),
  direct: t('visibility.direct'),
};
