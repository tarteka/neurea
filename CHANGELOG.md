# Cambios

Numeración `0.x.y`: `x` sube con funciones nuevas e `y` con arreglos.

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
