import { app, BrowserWindow, dialog, safeStorage, shell } from 'electron';
import { writeFileSync } from 'node:fs';
import electronUpdater from 'electron-updater';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aquí = dirname(fileURLToPath(import.meta.url));

if (!app.requestSingleInstanceLock()) app.exit(0);

// Cualquier fallo al arrancar: aviso claro y archivo error.log en la carpeta de datos (para pasárnoslo).
const fallo = (e: unknown) => {
  const texto = e instanceof Error ? (e.stack ?? e.message) : String(e);
  try { writeFileSync(join(app.getPath('userData'), 'error.log'), texto); } catch { /* sin disco: solo el aviso */ }
  dialog.showErrorBox('GlowPilot no ha podido arrancar', texto.slice(0, 600));
  app.exit(1);
};
process.on('uncaughtException', fallo);
process.on('unhandledRejection', fallo);

// Electron no emite 'ready' hasta que el módulo de entrada termina de cargarse: nada de await al nivel superior.
/** Busca versión nueva en GitHub Releases al abrir. Solo en Windows: en Mac sin firma de Apple el sistema impide instalar actualizaciones solas. */
function buscarActualizaciones(ventana: BrowserWindow) {
  if (!app.isPackaged || process.platform !== 'win32') return;
  const { autoUpdater } = electronUpdater;
  autoUpdater.on('update-downloaded', async info => {
    const { response } = await dialog.showMessageBox(ventana, {
      type: 'info', buttons: ['Reiniciar ahora', 'Más tarde'], defaultId: 0, cancelId: 1,
      title: 'Actualización lista', message: `Hay una versión nueva (${info.version}).`,
      detail: 'Se instalará al reiniciar. Tus datos y ajustes no se pierden. Si eliges "Más tarde", se instalará la próxima vez que cierres la app.',
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });
  // Sin internet o sin versión nueva no hay nada que contar: se ignora.
  autoUpdater.checkForUpdates().catch(() => {});
}

async function arrancar() {
  await app.whenReady();
  // Hay que fijar el entorno antes de importar la API: config.ts y db.ts lo leen al cargarse.
  process.env.PORT = '0';
  process.env.DB_PATH = join(app.getPath('userData'), 'prospector.db');
  process.env.WEB_DIR = join(aquí, 'web');
  process.env.AJUSTES_PATH = join(app.getPath('userData'), 'ajustes.json');
  // Las claves (Apify, correo) se guardan cifradas con la clave del usuario del sistema (DPAPI en Windows, Llavero en Mac).
  if (safeStorage.isEncryptionAvailable())
    (await import('../api/src/config.ts')).usarCifrado({
      cifrar: t => safeStorage.encryptString(t).toString('base64'),
      descifrar: t => safeStorage.decryptString(Buffer.from(t, 'base64')),
    });
  const { puerto } = await import('../api/src/server.ts');

  const ventana = new BrowserWindow({ width: 1280, height: 860, title: 'GlowPilot Prospector', autoHideMenuBar: true });
  await ventana.loadURL(`http://127.0.0.1:${puerto}`);
  // Enlaces externos (Instagram, etc.) al navegador, no dentro de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => (shell.openExternal(url), { action: 'deny' }));
  buscarActualizaciones(ventana);
  app.on('second-instance', () => (ventana.isMinimized() && ventana.restore(), ventana.focus()));
}

app.on('window-all-closed', () => app.quit());

arrancar().catch(fallo);
