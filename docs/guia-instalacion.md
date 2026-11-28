# GlowPilot Prospector · Guía de instalación

Programa para buscar peluquerías, barberías y centros de estética en una zona, elegir a quién escribir y llevar el seguimiento.
No hace falta saber de informática: se instala como cualquier otro programa.

## 1. Descargar

Entra en **https://github.com/educf93/glowpilot-prospector/releases/latest** y, en la lista *Assets*, descarga el archivo que corresponde a tu ordenador:

| Tu ordenador | Archivo |
|---|---|
| **Windows** | `GlowPilot-Prospector-Setup-….exe` |
| **Mac con chip Apple** (M1, M2, M3, M4…) | `GlowPilot-Prospector-….-arm64.dmg` |
| **Mac Intel** (más antiguo) | `GlowPilot-Prospector-….-x64.dmg` |

¿No sabes qué Mac tienes? Menú  → *Acerca de este Mac*: si pone "Chip Apple …" es el primero; si pone "Intel", el segundo.

## 2. Instalar en Windows

1. Abre el archivo `.exe` que has descargado.
2. Windows mostrará una pantalla azul que dice **"Windows protegió su PC"**. Es normal: el programa es nuevo y todavía no tiene el sello de Microsoft (cuesta dinero y no lo hemos pagado).
   Pulsa **"Más información"** y después **"Ejecutar de todos modos"**.
3. Espera unos segundos. Se instala solo, crea un acceso directo en el escritorio y abre el programa.

No pide contraseña de administrador.

## 2 bis. Instalar en Mac

1. Abre el archivo `.dmg` y arrastra **GlowPilot Prospector** a la carpeta **Aplicaciones**.
2. Abre el programa desde Aplicaciones. El Mac dirá que no puede comprobar si es seguro. Pulsa **"Hecho"** (o "Cancelar").
3. Ve a **Ajustes del Sistema → Privacidad y seguridad**, baja hasta el apartado *Seguridad* y pulsa **"Abrir igualmente"** junto al nombre del programa. Confirma con tu contraseña.
   Ese botón solo aparece durante aproximadamente una hora después del primer intento; si ya no está, repite el paso 2.
4. A partir de ahora se abre con doble clic como cualquier otro.

> En Mac no hemos podido probar todavía el instalador. Si te dice que el programa "está dañado y no se puede abrir", abre la app *Terminal* y pega esta línea, luego vuelve a intentarlo:
> `xattr -dr com.apple.quarantine "/Applications/GlowPilot Prospector.app"`

## 3. Primer uso: configurar

Al abrir el programa, entra en la pestaña **Ajustes** (arriba).

1. **Token de Apify** (obligatorio para buscar): te lo da quien te entrega el programa (se obtiene en apify.com → *Settings* → *API & integrations*). Pégalo y pulsa **Guardar**.
   Sin token el programa abre, pero al buscar dirá "Para buscar hace falta el token de Apify".
2. **Presupuesto mensual:** el máximo en dólares que se puede gastar en búsquedas al mes. Si una búsqueda lo supera, no se lanza.
3. **Correo de salida y buzón:** déjalos vacíos hasta que el equipo de marketing apruebe los textos y haya un correo de empresa.
4. **Envío real:** déjalo **desactivado**. Mientras esté así, el botón *Enviar* solo simula y lo apunta en Seguimiento; no sale ningún correo.

Las contraseñas y el token se guardan cifrados en tu ordenador. Nunca se muestran de nuevo: si quieres cambiarlos, escribe uno nuevo.

## 4. Uso diario

1. **Zona:** dibuja un círculo en el mapa (pulsa y arrastra), elige los tipos de negocio y mira cuánto costaría. Pulsa buscar.
2. **Resultados:** la lista viene ordenada de mayor a menor prioridad. Marca a quién quieres escribir.
3. **Mensajes:** revisa y edita cada borrador. Los negocios sin dato real para personalizar no tienen mensaje: se dejan para llamada.
4. **Envío:** con el envío desactivado, se simula. Los mensajes de Instagram se copian y se abre el perfil; tú los envías y luego los marcas como enviados.
5. **Seguimiento:** el estado de cada negocio (nuevo, contactado, respondió, llamada, cliente…).

## 5. Actualizaciones

- **Windows:** el programa busca solo versiones nuevas al abrirse. Si hay una, la descarga y te pregunta si reiniciar. Si eliges "Más tarde", se instala la próxima vez que lo cierres.
- **Mac:** hay que volver a descargar el `.dmg` nuevo de la misma página y arrastrarlo a Aplicaciones otra vez (los datos se conservan).

## 6. Dónde se guardan tus datos

- **Windows:** `C:\Users\<tu usuario>\AppData\Roaming\GlowPilot Prospector`
- **Mac:** `~/Library/Application Support/GlowPilot Prospector`

Ahí están el seguimiento (`prospector.db`) y los ajustes. Desinstalar el programa **no** borra esa carpeta. Para copia de seguridad, copia esa carpeta.

## 7. Desinstalar

- **Windows:** *Configuración → Aplicaciones → GlowPilot Prospector → Desinstalar*.
- **Mac:** arrastra el programa de *Aplicaciones* a la papelera.

## Si algo falla

Si al abrir aparece un aviso "GlowPilot no ha podido arrancar", se guarda un archivo `error.log` en la carpeta de datos (apartado 6). Envíalo a quien te dio el programa junto con una captura de pantalla.
