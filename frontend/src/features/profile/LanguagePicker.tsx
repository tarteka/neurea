import { useId, useState } from 'react';
import { Icon } from '../../shared/components/Icon';
import {
  changeLanguage,
  language,
  type Language,
  LANGUAGES,
  storedLanguage,
  t,
} from '../../shared/i18n';

interface Option {
  code: Language | null;
  name: string;
  flag: string | null;
}

/** Lista propia: la del navegador no puede mostrar imágenes en sus opciones. */
export function LanguagePicker() {
  const list = useId();
  const [open, setOpen] = useState(false);
  const chosen = storedLanguage();
  const options: Option[] = [
    { code: null, name: t('language.auto'), flag: null },
    // Cada idioma, con su propio nombre.
    ...Object.entries(LANGUAGES).map(([code, { name, flag }]) => ({
      code: code as Language,
      name,
      flag,
    })),
  ];
  const mark = (flag: string | null) =>
    flag ? <img className="flag" src={flag} alt="" /> : <Icon name="globe" />;

  return (
    <div
      className="language-picker"
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={list}
        onClick={() => setOpen(!open)}
      >
        {/* La bandera del idioma que se está viendo. */}
        {mark(LANGUAGES[language].flag)}
        <span className="sr-only">{t('settings.language')}: </span>
        {options.find((option) => option.code === chosen)?.name}
      </button>
      {open && (
        <ul id={list}>
          {options.map(({ code, name, flag }) => (
            <li key={code ?? 'auto'}>
              <button
                type="button"
                aria-current={code === chosen}
                onClick={() => {
                  setOpen(false);
                  if (code !== chosen) changeLanguage(code);
                }}
              >
                {mark(flag)}
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
