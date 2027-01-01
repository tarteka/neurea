import { Icon } from '../../shared/components/Icon';
import { type Choice, Picker } from '../../shared/components/Picker';
import {
  changeLanguage,
  language,
  type Language,
  LANGUAGES,
  storedLanguage,
  t,
} from '../../shared/i18n';

const flag = (src: string) => <img className="flag" src={src} alt="" />;

export function LanguagePicker() {
  const choices: Choice<Language | null>[] = [
    { value: null, name: t('language.auto'), mark: <Icon name="globe" /> },
    // Cada idioma, con su propio nombre.
    ...Object.entries(LANGUAGES).map(([code, { name, flag: src }]) => ({
      value: code as Language,
      name,
      mark: flag(src),
    })),
  ];
  return (
    <Picker
      label={t('settings.language')}
      value={storedLanguage()}
      choices={choices}
      // La bandera del idioma que se está viendo.
      mark={flag(LANGUAGES[language].flag)}
      onPick={changeLanguage}
    />
  );
}
