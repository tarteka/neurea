import { useEffect, useState } from 'react';
import { errorMessage } from '../../shared/api/client';
import { Avatar } from '../../shared/components/Avatar';
import { Icon } from '../../shared/components/Icon';
import { ErrorMessage, Loading } from '../../shared/components/Status';
import { Emojified } from '../../shared/emoji/Emojified';
import { useDocumentTitle } from '../../shared/hooks/useDocumentTitle';
import { DEFAULT_LOGO, useInstance } from '../../shared/instance';
import { PostText } from '../posts/PostText';
import { type About, getAbout, type ModeratedServer } from './api';
import { t } from '../../shared/i18n';

const MEASURES = [
  ['blocked', t('measure.blocked'), t('measure.blockedMeaning')],
  ['silenced', t('measure.silenced'), t('measure.silencedMeaning')],
  ['sensitive', t('measure.sensitive'), t('measure.sensitiveMeaning')],
  ['rejectMedia', t('measure.rejectMedia'), t('measure.rejectMediaMeaning')],
] as const;

export function AboutPage() {
  useDocumentTitle(t('nav.about'));
  const instance = useInstance();
  const [about, setAbout] = useState<About | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getAbout(controller.signal).then(setAbout, (cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    });
    return () => controller.abort();
  }, []);

  if (error) return <ErrorMessage message={error} />;
  if (!about) return <Loading />;
  const { contact } = about;
  const name = contact?.displayName || contact?.username || '';

  return (
    <>
      <h1>{t('nav.about')}</h1>
      <section className="card stack about-head">
        <img src={instance.logoUrl ?? DEFAULT_LOGO} alt="" width="72" height="72" />
        <h2>{instance.name}</h2>
        {instance.description && <p>{instance.description}</p>}
      </section>
      {contact && (
        <section className="card stack" aria-labelledby="about-contact">
          <h2 id="about-contact">{t('about.contact')}</h2>
          <div className="contact">
            <Avatar url={contact.avatarUrl} name={name} />
            <div>
              <strong>
                <Emojified text={name} />
              </strong>
              <span className="muted">{contact.handle}</span>
              {about.contactEmail && (
                <a className="muted" href={`mailto:${about.contactEmail}`}>
                  <Icon name="mail" />
                  {about.contactEmail}
                </a>
              )}
            </div>
          </div>
        </section>
      )}
      {about.aboutHtml && (
        <section className="card stack" aria-labelledby="about-text">
          <h2 id="about-text">{t('about.instance')}</h2>
          <PostText html={about.aboutHtml} />
        </section>
      )}
      <section className="card stack" aria-labelledby="about-rules">
        <h2 id="about-rules">{t('about.rules')}</h2>
        {about.rules.length > 0 ? (
          <ol className="rule-list">
            {about.rules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ol>
        ) : (
          <p className="muted">{t('about.noRules')}</p>
        )}
      </section>
      <section className="card stack" aria-labelledby="about-servers">
        <h2 id="about-servers">{t('about.servers')}</h2>
        <Servers servers={about.servers} />
      </section>
      <p className="muted about-version">
        Neurea {about.version}
        {' · '}
        <a href={t('about.websiteUrl')} target="_blank" rel="noopener noreferrer">
          {t('about.website')}
        </a>
        {about.sourceUrl && (
          <>
            {' · '}
            <a href={about.sourceUrl} target="_blank" rel="noopener noreferrer">
              {t('about.source')}
            </a>
          </>
        )}
      </p>
    </>
  );
}

function Servers({ servers }: { servers: ModeratedServer[] | null }) {
  if (!servers) {
    return <p className="muted">{t('about.serversHidden')}</p>;
  }
  if (!servers.length) return <p className="muted">{t('about.noServers')}</p>;
  return (
    <ul className="rows">
      {servers.map((server) => (
        <li key={server.domain}>
          <div className="row-name">
            <strong>{server.domain}</strong>
            {server.reason && <span className="muted">{server.reason}</span>}
          </div>
          {MEASURES.filter(([key]) => server[key]).map(([key, label, meaning]) => (
            <span key={key} className={`state-tag ${key}`} title={meaning}>
              {label}
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}
