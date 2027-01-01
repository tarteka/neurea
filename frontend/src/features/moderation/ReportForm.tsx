import { useState } from 'react';
import { ConfirmButton } from '../../shared/components/ConfirmButton';
import { t } from '../../shared/i18n';
import { reportAccount } from './api';

/** Denuncia ante los moderadores del servidor de la cuenta. */
export function ReportForm({ accountId, domain }: { accountId: string; domain: string }) {
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);

  if (sent) return <p role="status">{t('report.sent', { domain })}</p>;
  return (
    <div className="stack">
      <label>
        {t('report.comment')}
        <textarea
          value={comment}
          maxLength={1000}
          rows={3}
          onChange={(event) => setComment(event.target.value)}
        />
        <span className="muted">{t('report.hint', { domain })}</span>
      </label>
      <ConfirmButton
        label={t('report.send', { domain })}
        question={t('report.question')}
        onConfirm={async () => {
          await reportAccount(accountId, comment);
          setSent(true);
        }}
      />
    </div>
  );
}
