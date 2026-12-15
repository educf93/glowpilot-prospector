# GlowPilot · Prospector

Dibujas un círculo en el mapa, la app busca peluquerías, barberías, estética y uñas dentro, las ordena de más a menos prioridad según
`../perfil-cliente.md`, eliges a quién escribir, editas cada mensaje, envías y todo queda en el seguimiento (CRM).

## Arrancar

```bash
npm install
cp .env.example .env   # opcional: sin .env arranca con envío real (ENVIO_ACTIVO=false lo simula); el token de Apify se pone en Ajustes
npm run dev            # API en :3001, web en http://localhost:5173
```

App de escritorio (ventana propia, sin navegador): `npm run desktop`. Guarda la BD en la carpeta de datos del usuario
(Windows: `%APPDATA%\@glowpilot\desktop`). Si falla al arrancar deja un `error.log` ahí.

**Ajustes** (pestaña en la app): token de Apify, presupuesto, correo de salida, buzón y el interruptor de envío real. Se guardan en `ajustes.json`
junto a la BD, con token y contraseñas cifrados (en la app de escritorio, con la clave del sistema). El `.env` sigue valiendo en desarrollo como
valor de partida; lo guardado en Ajustes manda sobre él. Los ajustes de Instagram (webhook) siguen solo en `.env`.

**Instalador**: `npm run instalador` genera `apps/desktop/release/GlowPilot-Windows-<versión>.exe` (doble clic, instala solo para el usuario,
sin permisos de administrador, crea acceso directo). Sin firma de código, Windows muestra "Windows protegió tu PC" → *Más información* → *Ejecutar de todos modos*.
El `.dmg` de Mac se genera igual pero solo desde un Mac (o desde CI); sin firma, desde macOS Sequoia hay que abrirlo una vez y pulsar *Abrir igualmente* en
Ajustes del Sistema → Privacidad y seguridad (el clic derecho → Abrir ya no vale). Guía para la usuaria final: [`docs/guia-instalacion.md`](docs/guia-instalacion.md).
El icono es provisional (`apps/desktop/build/icon.png`).

**Publicar una versión** (`.github/workflows/lanzar.yml`): `git tag v0.2.0 && git push --tags`. GitHub Actions compila en Windows y Mac, pasa `typecheck` y
tests, y sube los instaladores a la Release de esa etiqueta. La versión sale de la etiqueta. El repositorio tiene que ser `prospector/` (no la carpeta padre,
que lleva leads y correos) y **público**: la app consulta las Releases sin credenciales. En Windows la app avisa sola de versiones nuevas al abrirse;
en Mac, sin firma de Apple, no puede instalarlas sola y hay que descargar el `.dmg` nuevo.

Requisitos: Node 24 (usa el SQLite que trae Node de serie).

## Monorepo

| Carpeta | Qué es |
|---|---|
| `packages/core` | Reglas del perfil de cliente en código: descartes, grado A/B/C, puntuación, borradores de mensajes, costes de Apify. Con tests (`npm test`). |
| `apps/api` | Servidor (Fastify). Busca en Apify, guarda en SQLite, envía correos (SMTP), lee respuestas (IMAP) y recibe el webhook de Instagram. |
| `apps/desktop` | Electron: arranca la API en un puerto libre, la web ya compilada y abre la ventana. |
| `apps/web` | Interfaz (React + Vite + Leaflet/OpenStreetMap). Pasos: Zona → Resultados → Mensajes → Envío, y la pestaña Seguimiento. |

## Cómo funciona cada paso

1. **Zona**: pulsa en el mapa y arrastra para dibujar el círculo. Elige nichos y opciones; antes de buscar ves el coste máximo en Apify.
   Si la búsqueda pasa del presupuesto del mes (`PRESUPUESTO_MENSUAL_USD`), no se lanza.
2. **Resultados**: tabla ordenada por prioridad, con grado, señales y motivo de descarte. Selecciona uno, varios o todos.
3. **Mensajes**: un borrador por negocio a partir de un dato real (rating y reseñas, bio de Instagram, reserva por WhatsApp). Se edita a mano.
   Sin dato real o sin canal escrito, no hay mensaje: se queda para llamada.
4. **Envío**: con `ENVIO_ACTIVO=false` (por defecto) se simula y se apunta en el seguimiento. Con `true` y el SMTP configurado, los correos salen
   desde la cuenta de GlowPilot.

**Instagram**: la API oficial de Meta no permite enviar un primer mensaje a quien no te ha escrito antes. La app deja el mensaje listo para copiar,
abre el perfil y luego lo marcas como enviado. Las respuestas sí entran solas por el webhook (`/webhooks/instagram`, firmado con `IG_APP_SECRET`).

## CRM

Todavía no se ha elegido proveedor. Hay un CRM local (SQLite, `apps/api/data/prospector.db`) detrás de la interfaz `Crm` de
`apps/api/src/crm.ts`. Para conectar HubSpot, Pipedrive, etc., se escribe otro objeto que cumpla esa interfaz y se cambia la última línea del archivo.

Etapas: nuevo → contactado → respondió → llamada → cliente, más descartado y no contactar. Un negocio que ya no está en "nuevo" no vuelve a salir en
las búsquedas. Las respuestas al correo se enlazan con su envío por las cabeceras `In-Reply-To`/`References` (se revisa el buzón cada 5 minutos);
los rebotes se marcan como rebote.

## Pendiente

- Elegir CRM y escribir su adaptador.
- Correos corporativos (SMTP/IMAP) y aprobación de los textos por marketing antes de poner `ENVIO_ACTIVO=true`.
- App de Meta para el webhook de Instagram (necesita una URL pública; en local, un túnel tipo ngrok).
- Recalibrar los pesos de la puntuación cuando haya respuestas reales (`../correos/analizar.js`).
