import { t } from '../i18n';

/** Junto al nombre de las cuentas que se anuncian como automáticas. */
export function BotTag({ bot }: { bot?: boolean | undefined }) {
  return bot ? <span className="state-tag">{t('account.bot')}</span> : null;
}
