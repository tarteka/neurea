# Cómo colaborar

[English](CONTRIBUTING.md) · **Español**

## Traducir Neurea

Los textos de la web están en [`frontend/src/locales`](frontend/src/locales), un
archivo por idioma. El español (`es.json`) es la referencia.

### Corregir una traducción

Cambia el texto en el archivo de tu idioma y envía una _pull request_.

### Añadir un idioma

1. Copia `es.json` con el código del idioma (`ca.json`, `fr.json`…).
2. Traduce los valores. Las claves (lo que va antes de los dos puntos) no se cambian.
3. Añádelo a `LANGUAGES`, en [`frontend/src/shared/i18n.ts`](frontend/src/shared/i18n.ts),
   con su nombre en ese mismo idioma y su bandera (un SVG de 60×40 en `locales/flags`).
4. Ejecuta `pnpm check`: avisa si falta o sobra alguna clave o algún hueco.

### Reglas

- Lo que va entre llaves, como `{{count}}`, se rellena solo: no lo traduzcas.
- Las claves acabadas en `_one` y `_other` son el singular y el plural. Si tu idioma
  tiene más formas, añade las que use
  ([sufijos de i18next](https://www.i18next.com/translation-function/plurals)).
- Nombres propios como Neurea, Fediverso (o su forma habitual en tu idioma) o
  Markdown se respetan.

### Al cambiar código

Ningún texto visible se escribe en los componentes: se añade su clave a **todos** los
archivos de idioma y se usa con `t('grupo.clave')`. Los errores del servidor llevan
un código (`InvalidInputError(mensaje, código, valores)`) y se traducen en
`serverError.<código>`.
