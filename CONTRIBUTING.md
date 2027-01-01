# Contributing

**English** · [Español](CONTRIBUTING.es.md)

## Translating Neurea

The web texts live in [`frontend/src/locales`](frontend/src/locales), one file per
language. Spanish (`es.json`) is the reference.

### Fixing a translation

Change the text in your language's file and send a pull request.

### Adding a language

1. Copy `es.json` using the language code as its name (`ca.json`, `fr.json`…).
2. Translate the values. Do not change the keys (what comes before the colon).
3. Add it to `LANGUAGES`, in [`frontend/src/shared/i18n.ts`](frontend/src/shared/i18n.ts),
   with its name in that same language and its flag (a 60×40 SVG in `locales/flags`).
4. Run `pnpm check`: it reports any missing or extra key or placeholder.

### Rules

- Anything in double braces, such as `{{count}}`, is filled in automatically: do not
  translate it.
- Keys ending in `_one` and `_other` are the singular and the plural. If your language has
  more forms, add the ones it uses
  ([i18next suffixes](https://www.i18next.com/translation-function/plurals)).
- Keep proper names such as Neurea or Markdown, and use your language's usual word for
  the fediverse.

### When changing code

No visible text is written in the components: add its key to **every** language file and
use it with `t('group.key')`. Server errors carry a code
(`InvalidInputError(message, code, values)`) and are translated under `serverError.<code>`.
