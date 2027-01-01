# Matriz de interoperabilidad

Solo se marca lo que se ha probado de verdad.

| Función | Servidor de pruebas (Fedify 2.4.7) | Mastodon | Pleroma / Akkoma |
| --- | --- | --- | --- |
| WebFinger, actor, NodeInfo | Probado | Probado (WebFinger y actor) | Sin probar |
| Recibir y deshacer seguimientos | Probado | Probado (recibir) | Sin probar |
| Buscar y seguir cuentas | Probado | Probado | Sin probar |
| Publicar, borrar, actualizar perfil | Probado | Probado (publicar) | Sin probar |
| Recibir publicaciones, ediciones y borrados | Probado | Sin probar | Sin probar |
| Menciones | Probado | Sin probar | Sin probar |
| Favoritos y republicaciones | Probado | Sin probar | Sin probar |
| Responder y recibir respuestas | Probado | Sin probar | Sin probar |
| Imágenes adjuntas | Probado | Sin probar | Sin probar |
| Etiquetas y edición | Probado (envío) | Sin probar | Sin probar |
| Visibilidad y mensajes directos | Probado | Sin probar | Sin probar |
| Aprobar y expulsar seguidores | Probado | Sin probar | Sin probar |
| Audio y vídeo propios | Probado (envío) | Sin probar | Sin probar |
| Conversaciones completas | Probado | Sin probar | Sin probar |
| Cabecera y campos del perfil | Probado | Sin probar | Sin probar |
| Etiquetas seguidas (API de Mastodon) | Simulada | Sin probar | Sin probar |
| Bloqueos | Probado | Sin probar | Sin probar |

"Probado" significa en la misma máquina, por HTTP y contra un servidor construido
con la misma biblioteca: no anticipa las particularidades de otros programas.

La columna de Mastodon recoge lo comprobado el 2027-01-01 entre una instancia
desplegada y mastodon.social.
