# Revisión de seguridad

Revisión interna del código (31-12-2026), hecha por quien lo escribió. **No es una
auditoría independiente.**

| Riesgo | Medida | Cómo se comprobó |
| --- | --- | --- |
| SSRF al consultar o entregar | Fedify rechaza direcciones privadas | Pruebas de consulta y de entrega |
| Actividades falsificadas | Firmas verificadas por Fedify; cada actor solo actúa sobre lo suyo | Pruebas sin firma, con otra clave y suplantando |
| XSS | HTML remoto saneado; el propio, escapado; CSP en frontend y API | Pruebas de saneado; CSP vista en el navegador, sin sesión |
| CSRF | `Origin` en las peticiones que modifican; la búsqueda rechaza otros sitios | Pruebas |
| Fuerza bruta | Límite de intentos y Argon2id | Pruebas |
| Abuso del inbox | Tamaño, `Content-Length` y frecuencia limitados | Pruebas de tamaño |
| Claves y secretos | Clave privada cifrada; `.env` fuera de git y de las imágenes | Pruebas; reglas de exclusión |
| Contenedores | Sin root, solo lectura, sin capacidades; PostgreSQL sin salida ni puertos | Arranque local |
| Dependencias | `pnpm audit` | Sin avisos |

Sin revisar: vulnerabilidades de las imágenes base, pruebas de carga o de
penetración y el comportamiento ante respuestas remotas hostiles muy grandes.
Lo pendiente está en [limitaciones.md](limitaciones.md).
