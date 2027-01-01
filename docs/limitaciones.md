# Limitaciones conocidas y mejoras pendientes

Se añade aquí cada limitación que se encuentre, y se quita al resolverla. Lo que ya
está planificado por fases se sigue en el [roadmap](roadmap.md).

## Sin verificar

- Interoperabilidad con Mastodon, Pleroma, Akkoma u otros: las pruebas usan un
  segundo servidor Fedify en local. Requiere un dominio HTTPS público.
- En una consola real solo se ha usado `account:create`, en Windows.
  `account:password` y Linux, solo con un terminal simulado.
- La copia y restauración se probó en contenedores Linux, no en un servidor.
- El despliegue no se ha hecho: certificado público, correo de avisos de Caddy y
  arranque tras reiniciar el servidor están sin probar.
- La interfaz servida por Caddy no se ha probado desde que se cerró el acceso sin
  sesión ni con la política nueva para audio y vídeo.
- El reproductor se probó con un audio WAV; con un vídeo real, no.
- La interfaz no se ha probado con lector de pantalla ni en navegadores distintos
  del integrado.
- La prueba del límite de tamaño del inbox se colgó una vez al cerrar el servidor.
  Los rechazos cierran ahora la conexión, pero no se confirmó que fuera la causa.

## Cuenta y sesiones

- Contraseña olvidada: desde la web hace falta la actual; si no, solo con `pnpm account:password` en el servidor.
- El límite de intentos vive en memoria: se reinicia con el proceso y no sirve para
  varias réplicas. Su techo global permite que un atacante bloquee el acceso un rato.

## Sustitución de Pleroma

- No se puede conservar la identidad de una instancia anterior (actor, claves,
  seguidores) ni importar sus publicaciones. Ver [despliegue.md](despliegue.md).
- El logotipo se sube como JPEG, PNG o WebP (no SVG) y es uno solo para acceso,
  cabecera e icono de la pestaña; no hay variantes para tema claro u oscuro.
- El título y el icono que trae el HTML son los de Neurea hasta que la
  interfaz carga los ajustes. El nombre no se publica en NodeInfo ni en el actor.

## Publicaciones

- Adjuntos propios: hasta 4, guardados en PostgreSQL. Imágenes JPEG, PNG o WebP
  (se convierten a WebP, sin animación ni metadatos) y audio o vídeo MP4, WebM, MP3,
  M4A u Ogg de hasta 40 MB. No se admite MOV.
- Al audio y al vídeo se les quitan con ffmpeg las etiquetas (ubicación, modelo,
  fechas, carátula, capítulos) y las pistas que no sean de imagen o sonido, incluidos
  los subtítulos. No se recodifican: lo que se vea u oiga en la grabación se publica,
  igual que las marcas que el codificador deje dentro del propio flujo.
- Si el navegador de otra persona no entiende el códec, no se reproducirá. Subir un
  archivo lo carga entero en memoria.
- ffmpeg procesa archivos subidos: hay que reconstruir la imagen para recibir sus
  parches de seguridad.
- Al editar no se guarda historial ni se avisa de nuevo a los mencionados. Los
  adjuntos se pueden quitar y añadir, pero no reordenar.

## Visibilidad y mensajes directos

- Los mensajes no van cifrados: los pueden leer quienes administren cada servidor.
- Los adjuntos de algo privado son accesibles por cualquiera que tenga su dirección.
- Lo privado no se sirve al consultarlo, solo al entregarlo: otro servidor no podrá
  recuperarlo después, ni verá el hilo quien no lo recibiera.
- En lo privado, editar no quita destinatarios; para eso hay que borrar y repetir.
- Un directo remoto se reconoce por sus destinatarios, con las convenciones de
  Mastodon; otros programas podrían clasificarse mal.
- La respuesta a un mensaje de grupo solo va a su autor y a quien menciones.
- Los mensajes no se agrupan por conversación ni tienen contador propio.

## Seguidores

- Al desactivar la aprobación manual, las solicitudes pendientes siguen esperando.
- Expulsar envía un `Reject`; no está comprobado que todos los programas lo respeten.

- La web exige sesión, pero las publicaciones siguen siendo públicas por ActivityPub
  (objetos y outbox), igual que las imágenes y el avatar. No es privacidad.
- La dirección de cada publicación, que se envía a otros servidores, muestra la
  pantalla de acceso a quien la visite.
- Texto plano de hasta 500 caracteres.
- Las subidas sin publicar se borran pasado un día, al subir otra. Hasta entonces
  ocupan sitio; la interfaz no las recupera si recargas.
- Guardar una publicación y asociar sus imágenes no es una sola transacción.
- La página de una etiqueta solo reúne publicaciones de esta instancia, y las
  etiquetas remotas enlazan a su servidor de origen. Máximo 10 por publicación.
- Una imagen ya servida puede seguir en cachés ajenas un día tras borrarla.
- Una mención que no se resuelve en 5 segundos queda como texto, sin avisar. No
  distingue dos cuentas cuyo nombre solo cambie en mayúsculas.
- La URL HTML de una publicación no sirve para buscarla desde otro servidor: hace
  falta la URL del objeto ActivityPub.

## Federación

- La publicación se guarda y luego se encola: si el proceso muere entre ambos pasos,
  ese envío no se hace. Lo ya encolado no se pierde.
- El proceso web también trabaja la cola.
- Las entregas usan la política de reintentos por defecto de Fedify.
- El límite del inbox es por IP y en memoria.
- La colección de seguidores es pública.
- Perder `KEY_ENCRYPTION_KEY` o cambiar de dominio rompe la identidad. No hay
  rotación de claves ni migración de cuenta.

## Timeline y cuentas remotas

- No se importan publicaciones anteriores al seguimiento.
- Los adjuntos remotos se muestran desde su servidor (hasta 4, sin copia local); el
  audio y el vídeo, con el reproductor del navegador, que solo admite sus formatos
  (sin HLS, así que parte de PeerTube no se verá). Los guardados antes de este cambio solo avisan.
- De una respuesta remota a otra remota no se muestra el contexto: la conversación
  solo enlaza las respuestas directas a tus publicaciones y aquello a lo que respondes.
- Las respuestas remotas recibidas antes de este cambio no aparecen en la conversación.
- Una publicación republicada puede salir dos veces en el inicio.
- Se descarta el contenido remoto de más de 100 000 caracteres.
- Los datos de una cuenta remota solo se refrescan al buscarla o si envía un `Update`.
- Las publicaciones remotas guardadas no caducan.
- Las publicaciones remotas guardadas antes de este cambio no tienen etiquetas ni
  enlace a lo que responden: no salen al seguir una etiqueta ni se unen a su
  conversación.
- El inicio y los mensajes consultan cada 30 segundos con la pestaña visible; avisos,
  conversaciones y conexiones no. Las ediciones y borrados no se refrescan solos.
- Las listas de seguidores y seguidos no se paginan, y cada fila consulta todos los
  seguidores: conviene optimizarlo si crecen.

## Búsqueda y listas

- Solo se busca en lo propio y en lo que ha llegado a la instancia, por texto literal
  (distingue acentos) y sin índice: irá más lento con muchas publicaciones.
- Las listas solo admiten cuentas seguidas, no incluyen tus publicaciones y no se
  pueden renombrar.

## Conversaciones completas

- Se piden a los otros servidores al abrirlas, con un tope de 100 publicaciones, 40
  peticiones y unos 10 segundos. Cada vez se vuelven a consultar.
- Solo aparece lo que cada servidor anuncia en `replies` y lo que ya teníamos.
  Lo privado de otros que no nos llegó no se ve.
- Lo descargado se guarda como el resto: puede aparecer en la búsqueda, en la página
  de su cuenta y, si la sigues, en el inicio con su fecha original.
- Nuestras publicaciones no anuncian `replies`: otros servidores no pueden recomponer
  el hilo a partir de las nuestras.

## Etiquetas seguidas

- La instancia solo recibe lo de quien sigue. Para lo demás consulta cada 10 minutos
  la API pública de hasta 3 servidores elegidos, que ven así qué etiquetas sigues y
  la dirección IP del servidor. Sin servidores no se consulta nada.
- Muchos servidores exigen cuenta para esa API. No está probado contra ninguno real.
- Se piden 10 publicaciones por etiqueta y servidor, y no se recorre el historial.
- Al dejar de seguir, lo ya descargado se conserva, aunque sale del inicio.
- No hay suscripción a relés.

## Verificación en dos pasos

- Solo códigos de app (TOTP); no hay llaves de seguridad ni passkeys.
- Los códigos de recuperación no se pueden renovar sin desactivar y volver a activar.
- Con la contraseña robada se pueden agotar los intentos de código y dejar fuera al
  dueño durante 15 minutos cada vez: cambia la contraseña desde la consola.
- Si se cambia `KEY_ENCRYPTION_KEY`, los códigos de la app dejan de poder comprobarse;
  se arregla con `account:disable-2fa`.

## Pruebas

- `timeline federado > ignora lo que no es público, ajeno o de cuentas no seguidas`
  (`relationships.test.ts`) ha fallado una vez y ha pasado al repetir: sin investigar.

## Perfil

- Los enlaces se verifican solo al guardar el perfil; si la página cambia después, la
  marca sigue. Para Mastodon la verificación la hace cada servidor por su cuenta.
- La página enlazada debe enlazar a `/@usuario` con `rel="me"`, y solo se aceptan
  direcciones HTTPS.
- De las cuentas remotas se muestran cabecera y campos, sin marca de verificado, y
  solo si se han actualizado desde este cambio.
- `/@usuario` solo sirve la página web: pegar esa dirección en el buscador de otro
  servidor probablemente no encuentre la cuenta. Hay que buscar `@usuario@dominio`.

## Interacciones y avisos

- Al responder a otro servidor solo se menciona a su autor, no al resto del hilo.
- Solo se reacciona a publicaciones remotas, y solo se avisa de reacciones a las propias.
- Tus republicaciones no aparecen en tu inicio, en tu perfil ni en el outbox.
- Los contadores de favoritos y republicaciones salen de los avisos: bloquear una
  cuenta puede reducirlos, y no se publican por ActivityPub.
- Cualquiera puede mencionarte y generar avisos; la única defensa es bloquear.

## Bloqueos

- El contenido público (actor y publicaciones) sigue siendo legible por lo bloqueado.
- Lo que ya estaba en la cola antes de bloquear se envía igualmente.
- No se envía `Block`, `Undo` ni `Reject`: la otra parte sigue creyendo que te sigue.
- Desbloquear no recupera seguidores, seguimientos ni avisos.
- El filtro de dominio se aplica en memoria sobre todas las cuentas conocidas.

## Cronología «Fediverso» y relays

- Los relays solo se han probado con uno simulado; ninguno real.
- Solo relays «estilo Mastodon» (se indica su bandeja `…/inbox`). Los que exigen
  seguir al actor del relay no se admiten.
- Un relay reenvía con la firma del autor: lo que publiquen servidores que no firman así
  se rechaza, salvo que el relay lo anuncie.
- Con un relay conectado se acepta cualquier publicación pública firmada que llegue,
  venga o no a través de él.
- La limpieza diaria borra publicaciones remotas antiguas, pero no las cuentas remotas
  que dejan de usarse. El disco no se recupera hasta que PostgreSQL lo reutiliza.
- De una conversación en la que participas solo se conserva lo contestado y lo que te
  contesta; el resto del hilo puede borrarse.
- La bandeja admite 300 peticiones por minuto y dirección; un relay grande puede
  superarlo.
- Si llegan más de 20 publicaciones en 30 segundos, «Ver publicaciones nuevas» salta las
  intermedias hasta que recargues.

## Moderación

- Silenciar no retira los avisos anteriores.
- Las medidas no se aplican a las imágenes de perfil que salen en los avisos.
- No hay denuncias, importación de listas de bloqueo ni caducidad de las medidas.
- Las medidas sobre una instancia con puerto en la dirección no se aplican.
- La marca de «sensible» del autor solo vale para lo recibido desde ahora.

## Avisos de contenido y adjuntos sensibles

- La marca de sensible es de la publicación entera, no de cada imagen: ActivityPub, tal
  como lo usa Mastodon, no la tiene por archivo.
- El difuminado es solo visual: la imagen se descarga aunque no la muestres, y quien
  tenga su dirección la ve sin difuminar.
- Al responder a algo con aviso no se copia el aviso.
- No hay opción para mostrar siempre o nunca lo sensible.
- Cómo los muestran Mastodon o Pleroma no se ha probado.

## Privacidad y despliegue

- El navegador carga los avatares e imágenes remotas desde su servidor, que ve tu IP.
- La aplicación usa el usuario administrador de PostgreSQL.
- Las imágenes base no están fijadas por resumen ni se analizan.
- Los scripts de copia necesitan Node en el servidor, o el contenedor descrito en
  [despliegue.md](despliegue.md); desde él, las copias quedan a nombre de root.
- Sin supervisión, alertas ni rotación de logs.
- Las copias de seguridad son manuales y sin cifrar.

## Licencia

- La web no enlaza al código fuente; solo se anuncia en NodeInfo si hay `SOURCE_URL`.
  Los repositorios son privados.
- Los archivos no llevan cabecera de licencia.

## Limpieza

- Quedan recursos de la plantilla de Vite sin usar (`frontend/src/App.css`,
  `frontend/src/assets/`, `frontend/README.md`).
