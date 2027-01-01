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

const MEASURES = [
  ['blocked', 'Bloqueado', 'no entra ni sale nada'],
  ['silenced', 'Silenciado', 'sus publicaciones no se muestran'],
  ['sensitive', 'Contenido sensible', 'sus adjuntos salen ocultos'],
  ['rejectMedia', 'Sin multimedia', 'no se muestran sus archivos'],
] as const;

export function AboutPage() {
  useDocumentTitle('Acerca de');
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
      <h1>Acerca de</h1>
      <section className="card stack about-head">
        <img src={instance.logoUrl ?? DEFAULT_LOGO} alt="" width="72" height="72" />
        <h2>{instance.name}</h2>
        {instance.description && <p>{instance.description}</p>}
      </section>
      {contact && (
        <section className="card stack" aria-labelledby="about-contact">
          <h2 id="about-contact">Contacto</h2>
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
          <h2 id="about-text">Sobre esta instancia</h2>
          <PostText html={about.aboutHtml} />
        </section>
      )}
      <section className="card stack" aria-labelledby="about-rules">
        <h2 id="about-rules">Reglas del servidor</h2>
        {about.rules.length > 0 ? (
          <ol className="rule-list">
            {about.rules.map((rule, i) => (
              <li key={i}>{rule}</li>
            ))}
          </ol>
        ) : (
          <p className="muted">No hay reglas publicadas.</p>
        )}
      </section>
      <section className="card stack" aria-labelledby="about-servers">
        <h2 id="about-servers">Servidores moderados</h2>
        <Servers servers={about.servers} />
      </section>
      <p className="muted about-version">
        Neurea {about.version}
        {about.sourceUrl && (
          <>
            {' · '}
            <a href={about.sourceUrl} target="_blank" rel="noopener noreferrer">
              Código fuente
            </a>
          </>
        )}
      </p>
    </>
  );
}

function Servers({ servers }: { servers: ModeratedServer[] | null }) {
  if (!servers) {
    return <p className="muted">Esta instancia no publica a quién modera.</p>;
  }
  if (!servers.length) return <p className="muted">No hay ningún servidor moderado.</p>;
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
