# Cambios

Numeración `0.x.y`: `x` sube con funciones nuevas e `y` con arreglos.

## 0.18.1 - 2027-01-02

### Añadido

- En los avisos, al pasar el ratón por una cuenta sale su tarjeta de perfil.

## 0.18.0 - 2027-01-02

### Añadido

- Página de favoritos, en el menú y en la API para aplicaciones.
- En favoritos y marcadores, lo que se desmarca sale de la lista al momento.

### Arreglado

- En los avisos, los seguidores nuevos muestran la fecha y los botones alineados.

## 0.17.5 - 2027-01-02

### Arreglado

- El texto de «Acerca de» admite títulos de Markdown.

## 0.17.4 - 2027-01-02

### Añadido

- Al guardar o publicar sale un aviso arriba a la derecha.

### Cambiado

- Las cuentas sin imagen muestran un avatar propio en lugar de la inicial del nombre.
- Las casillas de sí o no son ahora interruptores. Las de votar en una encuesta siguen igual.

## 0.17.3 - 2027-01-02

### Arreglado

- Las respuestas de una conversación vuelven a salir sangradas, hasta cuatro niveles.
- En móvil, la flecha de volver ya no flota en mitad de la pantalla.

## 0.17.2 - 2027-01-02

### Cambiado

- Las notificaciones del dispositivo se activan en Configuración → Apariencia → Avisos, con un interruptor.

### Arreglado

- Dentro de una conversación ya no sale «En respuesta a» encima de tus respuestas.

## 0.17.1 - 2027-01-02

### Arreglado

- Las conversaciones se abren al momento con lo guardado; lo que falta de otros servidores se
  busca después.
- En los avisos, tu publicación se ve como texto, en tres líneas, y no como un enlace entero.

## 0.17.0 - 2027-01-02

### Añadido

- Al pasar el ratón por una @mención de una publicación sale la tarjeta de esa cuenta.

### Cambiado

- Las publicaciones propias y ajenas se ven igual: impulsar antes que favorito, sin «En respuesta
  a» dentro de una conversación y sin el botón de conversación, que ya está en el menú «···».
- Al responder a alguien de otro servidor, el cuadro empieza con su mención y las de
  las cuentas que mencionaba. En lo ya recibido hace falta «Actualizar desde el origen».
  Requiere migración.

## 0.16.0 - 2027-01-02

### Añadido

- Publicaciones fijadas en el perfil (hasta 5), desde el menú «···»; se federan en la colección
  `featured` y funcionan en la API para aplicaciones. Requiere migración.

## 0.15.2 - 2027-01-02

### Cambiado

- Los formularios del perfil, la instancia y «Acerca de» se dividen en apartados; cada campo del
  perfil con su enlace va en un recuadro.
- En el perfil solo se ven los campos en uso, con botones para añadir y quitar (máximo 4).

## 0.15.1 - 2027-01-02

### Cambiado

- La pantalla abierta se distingue mejor en el menú lateral: barra e icono en color y, en los
  iconos de arriba, un subrayado.

### Arreglado

- Las imágenes que llegan sin formato declarado, como las del puente de Bluesky, se ven en
  vez de quedarse en «Ver archivo adjunto». Las ya recibidas se corrigen con «Actualizar
  desde el origen».
- Un avatar que ya no existe deja la inicial del nombre en vez de un hueco.
- El menú «···» se abre hacia donde quepa y no se sale de la pantalla.

## 0.15.0 - 2027-01-02

### Añadido

- El menú «···» de las publicaciones permite expandirlas y, en las ajenas, mencionar o
  escribir a su autor, silenciarlo, bloquearlo, denunciarlo e ir a los filtros. Las
  publicaciones propias también tienen menú.
- Silenciar una conversación: deja de haber avisos de lo que llegue colgando de ella.

## 0.14.0 - 2027-01-02

### Añadido

- Las citas que llegan de otros servidores se ven dentro de la publicación, también en la
  API para aplicaciones. Las publicaciones ya recibidas se completan con «Actualizar desde
  el origen».
- Pueden citarte: en el perfil se elige quién (cualquiera, quien te sigue o nadie), llega un
  aviso y se puede retirar el permiso desde el menú de la publicación que te cita.
- Citar: publicaciones propias o de otros servidores, pidiendo permiso a su autor y
  mostrando si está pendiente o denegado.

## 0.13.0 - 2027-01-02

### Añadido

- Web del proyecto en <https://tarteka.github.io/neurea/>, en inglés, español y euskera.
- El acceso y «Acerca de» enlazan a la web de Neurea. En el acceso, ese enlace y el de
  «Acerca de» son botones.

## 0.12.0 - 2027-01-02

### Añadido

- En Moderación, cada instancia tiene un icono para visitar su web.

## 0.11.2 - 2027-01-02

### Seguridad

- Una aplicación que solo tiene permiso de búsqueda ya no recibe publicaciones, que podían ser
  mensajes directos.
- Una cuenta ya no puede impedir, borrándola por adelantado, que llegue una publicación de otra
  cuenta de su servidor.
- Los borrados de las cuentas bloqueadas se atienden, como decía la documentación.

## 0.11.1 - 2027-01-02

### Seguridad

- Los adjuntos de las publicaciones para seguidores y de los mensajes directos ya no se pueden
  guardar en cachés compartidas.
- Los archivos propios se envían por trozos, sin cargarlos enteros en memoria.

## 0.11.0 - 2027-01-01

### Añadido

- En el menú de una publicación ajena, «Actualizar desde el origen» la vuelve a pedir a su
  servidor, por si se ha editado sin que llegara el aviso.

## 0.10.0 - 2027-01-01

### Añadido

- En el menú lateral, el apartado «Listas» se puede plegar.
- Los avisos se pueden borrar, de uno en uno o todos a la vez.

## 0.9.0 - 2027-01-01

### Añadido

- En «Mensajes», cada conversación sale plegada, con quién es y su último mensaje.
- Las publicaciones ajenas tienen un menú de tres puntos para copiar el enlace o abrirlas en su
  servidor.
- Al pasar el ratón por el autor de una publicación sale su perfil, con el botón de seguir.
- En un perfil, al pulsar el avatar se ve ampliado.

### Corregido

- En pantallas estrechas, los iconos de una publicación caben en una línea.
- La lista de emoticonos propios ya no queda pegada al borde.
- En una encuesta ajena, tu voto se cuenta al enviarlo, sin esperar al recuento de su servidor.
- Las publicaciones que solo adjuntan un enlace ya no avisan de que tienen adjuntos.
- Al pulsar una etiqueta en una publicación o biografía ajena se abre aquí, no en su servidor.

### Cambiado

- Las listas de visibilidad, duración de la encuesta y acción de los filtros usan el desplegable
  propio, como las de tema e idioma.

## 0.8.0 - 2027-01-01

### Añadido

- En Configuración → Federación → Bots, se pueden ocultar de «Fediverso» los bots que no sigues.
- Desde «Moderar», en el perfil de una cuenta, se puede denunciar ante los moderadores de su
  servidor.
- Las cuentas que se anuncian como automáticas llevan la etiqueta «Bot», en la web y en las
  aplicaciones. Las ya conocidas, cuando se vuelven a consultar.

### Cambiado

- En el menú, «Fediverso» pasa a los iconos de arriba y «Buscar» a la lista.

### Corregido

- Al pulsar «Seguir» en otro servidor y dar la dirección de esta instancia salía «Página no
  encontrada».

### Al actualizar

- Hay migraciones nuevas.

## 0.7.1 - 2027-01-01

### Corregido

- En las aplicaciones, las listas de seguidores y seguidos y los mensajes daban
  «not_found».
- Los emoticonos propios de cada cuenta se ven en nombres, biografías, campos del perfil, avisos
  de contenido y encuestas, en la web y en las aplicaciones. En las cuentas ya conocidas,
  aparecen cuando se vuelven a consultar, por ejemplo buscándolas por su dirección.

### Al actualizar

- Hay una migración nueva.

## 0.7.0 - 2027-01-01

### Añadido

- API compatible con Mastodon, para usar aplicaciones: autorización con OAuth; lectura de la
  cuenta, las cronologías, los perfiles y las conversaciones; publicar, responder, borrar, subir
  archivos, marcar favoritos, republicar y seguir; avisos, solicitudes de seguimiento, búsqueda,
  marcadores, encuestas, filtros, listas y avisos push en el móvil. No se ha probado con ninguna
  aplicación.
- En Configuración → Seguridad → Aplicaciones se ven las autorizadas y se les quita el acceso.
  Cambiar la contraseña las quita todas.

### Cambiado

- En Moderación → Cuentas, cada cuenta se ve con su imagen, nombre y dirección, como en
  «Conexiones».

### Corregido

- Las listas de Moderación quedan separadas de la línea de arriba.

### Al actualizar

- Hay migraciones nuevas y cambia `deploy/Caddyfile` (rutas de OAuth y de subida de archivos).

## 0.6.1 - 2027-01-01

### Cambiado

- Los avisos se ven en filas con avatar; un seguidor nuevo, como en «Conexiones», con «Te sigue»
  y sus botones.

### Corregido

- El botón de emoticonos queda alineado con el resto al escribir.
- El aviso de las notificaciones tiene más aire sobre las pestañas.

## 0.6.0 - 2027-01-01

### Añadido

- Marcadores: guarda publicaciones propias o ajenas y reléelas en «Marcadores».
- Filtros por palabras o etiquetas, para avisar u ocultar lo ajeno (Moderación → Filtros).
- Encuestas: crearlas, votar en las de otros servidores y recibir sus votos.
- Notificaciones en el móvil o el ordenador, también con la web cerrada. Se activan en la
  página de avisos.
- Al ampliar una imagen se pasa a las demás de la publicación.
- Emoticonos propios: se pueden subir varios a la vez o en un ZIP, agrupados por temas.
- El selector de emoticonos tiene buscador y pestañas por tema.
- NodeInfo incluye el nombre y la descripción de la instancia.

### Cambiado

- Caben hasta 1000 emoticonos propios (antes 200).
- Los enlaces del perfil van en un recuadro aparte de la biografía, uno por fila.
- Una solicitud de seguimiento sin responder se ve como «Pendiente» junto al nombre.

## 0.5.0 - 2027-01-01

### Añadido

- README, guía de colaboración y documentación en inglés, además de en español.
- La web también en euskera e inglés. Usa el idioma del navegador y se puede cambiar en
  Configuración → Apariencia → Idioma.
- Guía para colaborar en las traducciones (`CONTRIBUTING.md`).

### Cambiado

- En el perfil de otra cuenta, «Te sigue» va junto a su nombre.
- En «Apariencia», el tema, el color y el idioma se eligen en listas desplegables.

### Corregido

- El círculo del icono «Ver en su servidor» quedaba descentrado.
- Adjuntar un archivo de más de 40 MB daba un error genérico.

## 0.4.4 - 2027-01-01

### Añadido

- Al escribir `@` en una publicación se sugiere a quien sigues y a quien te sigue.

### Cambiado

- En el perfil de otra cuenta, «Expulsar» va junto a «Dejar de seguir» y «Moderar».
- «Te sigue» usa la misma etiqueta que los demás estados.

## 0.4.3 - 2027-01-01

### Corregido

- Cambiar las medidas de una cuenta o instancia ya moderada daba «Datos no válidos».

### Cambiado

- En «Acerca de», el correo de contacto va junto a tu usuario.
- «Moderación» separa las instancias y las cuentas moderadas en pestañas distintas.
- Las reglas del servidor se ven enteras y numeradas al editarlas, y en «Acerca de»
  van separadas y más legibles.
- El motivo de un servidor moderado se escribe junto a sus medidas, también al
  añadirlo, y se ve en el listado.
- Más espacio bajo «Nueva publicación».
- Pulsar el título de una página sube al principio.
- El aviso de publicaciones nuevas sigue a la vista al bajar, y al pulsarlo se ven
  desde arriba.

## 0.4.2 - 2027-01-01

### Añadido

- Elección del color principal en Configuración → Apariencia.

### Cambiado

- Más espacio en el menú y en «Conexiones»; «Tema» tiene título como las demás
  secciones.

## 0.4.1 - 2027-01-01

### Cambiado

- El botón de volver arriba va en el color principal, junto a la columna de
  publicaciones.

## 0.4.0 - 2027-01-01

Al actualizar se aplican migraciones nuevas de la base de datos.

### Añadido

- La web se puede instalar como aplicación (PWA), con el nombre y el logotipo de
  la instancia. Guarda solo la aplicación, nunca datos.
- Página «Acerca de», visible sin sesión: versión, código fuente, contacto, texto
  propio, reglas y, si se activa, servidores moderados con su motivo.
- Límite de caracteres por publicación configurable.
- Publicaciones en texto plano o Markdown.
- Vista previa del primer enlace.
- Selector de emoticonos y emoticonos propios, que se federan.
- Los GIF y WebP animados se mueven en emoticonos, avatar y cabecera.
- Las imágenes se amplían sobre la página en vez de abrir otra pestaña.
- Al pulsar una publicación se abre su conversación completa, con una flecha para
  volver a la lista en el punto donde estaba.
- Configuración divide cada pestaña en secciones, que se ven de una en una.
- Botón para volver arriba; los enlaces del menú llevan al principio.

### Cambiado

- El listado de relays muestra el servidor y el estado de un vistazo.
- En el perfil de otra cuenta, «Seguir», «Moderar» y el enlace a su servidor van junto
  a su nombre.

### Retirado

- Documentos de limitaciones, interoperabilidad y revisión de seguridad, y restos de
  la plantilla de Vite.

## 0.3.1 - 2027-01-01

### Cambiado

- NodeInfo anuncia por defecto el repositorio de GitHub.
- El consejo de añadir un relay en «Fediverso» desaparece cuando ya hay alguno.
- README nuevo, con capturas, insignias y diagrama de arquitectura.
- Documento de arquitectura actualizado; se retira el roadmap.

## 0.3.0 - 2027-01-01

### Añadido

- Verificación en dos pasos (app de autenticación y códigos de recuperación) en
  Configuración → Seguridad, y orden `account:disable-2fa` para desactivarla desde la
  consola. Añade una migración.

### Cambiado

- El perfil muestra cuántas cuentas sigues y cuántas te siguen, y el botón de editar
  está arriba a la derecha.
- En las publicaciones, el avatar, el nombre y la dirección del autor abren su perfil.
- La página del perfil propio pasa de `/perfil` a `/@usuario`. `/perfil` deja de
  existir: si otra web enlaza ahí con `rel="me"`, cambia el enlace y guarda el perfil.

## 0.2.0 - 2027-01-01

### Añadido

- El nombre de la instancia se pregunta al crear la cuenta.
- Cambio de contraseña en Configuración → Seguridad.
- Licencia GNU AGPL-3.0 y variable `SOURCE_URL`.

### Cambiado

- Las listas de cuentas ocupan una fila por cuenta.
- La pantalla de acceso ya no muestra la dirección de la cuenta.
- Valores iniciales neutros y guía de despliegue sin datos personales.

## 0.1.0

Primera versión: publicaciones, federación ActivityPub, relaciones, interacciones,
moderación, multimedia, relays y limpieza automática.
