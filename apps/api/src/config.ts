import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;

/** Ajustes editables desde la pantalla "Ajustes". Todo son textos; los números y el booleano se validan al guardar. */
export const CAMPOS = [
  'apifyToken', 'presupuesto', 'envioActivo', 'modoApp', 'twentyUrl', 'twentyToken',
  'smtpHost', 'smtpPuerto', 'smtpUsuario', 'smtpClave', 'smtpRemitente',
  'imapHost', 'imapPuerto', 'imapUsuario', 'imapClave',
] as const;
export type Campo = (typeof CAMPOS)[number];
export type Valores = Record<Campo, string>;
export const SECRETOS: ReadonlySet<Campo> = new Set<Campo>(['apifyToken', 'twentyToken', 'smtpClave', 'imapClave']);

/** Valores de partida: el .env (desarrollo) o los valores por defecto. El archivo de ajustes manda sobre esto. */
const deEntorno = (): Valores => ({
  apifyToken: env.APIFY_TOKEN ?? '', presupuesto: env.PRESUPUESTO_MENSUAL_USD ?? '5', envioActivo: env.ENVIO_ACTIVO ?? 'true', modoApp: env.MODO_APP ?? 'produccion',
  twentyUrl: env.TWENTY_URL ?? 'http://localhost:3000', twentyToken: env.TWENTY_TOKEN ?? '',
  smtpHost: env.SMTP_HOST ?? '', smtpPuerto: env.SMTP_PORT ?? '465', smtpUsuario: env.SMTP_USER ?? '',
  smtpClave: env.SMTP_PASS ?? '', smtpRemitente: env.SMTP_FROM ?? '',
  imapHost: env.IMAP_HOST ?? '', imapPuerto: env.IMAP_PORT ?? '993', imapUsuario: env.IMAP_USER ?? '', imapClave: env.IMAP_PASS ?? '',
});

/** Objeto único y mutable: el resto del código lee `config.x` en cada uso, así que los cambios se notan sin reiniciar. */
export const config = {
  puerto: Number(env.PORT ?? 3001),
  /** Sin token de Apify la app arranca, pero no puede buscar (modo 'demo'). */
  apifyToken: '',
  presupuestoMensualUsd: 5,
  /** Interruptor general de envío. Con false, "Enviar" solo simula. */
  envioActivo: true,
  /** 'desarrollo': busca en los locales ya guardados, sin llamar a Apify ni gastar. */
  desarrollo: false,
  /** CRM Twenty (opcional): sin token no se sincroniza nada. */
  twenty: { url: '', token: '' },
  smtp: { host: '', puerto: 465, usuario: '', clave: '', remitente: '' },
  imap: { host: '', puerto: 993, usuario: '', clave: '' },
  instagram: {
    /** Token de verificación del webhook de Meta (Instagram Messaging API). */
    webhookVerifyToken: env.IG_WEBHOOK_VERIFY_TOKEN ?? '',
    /** Secreto de la app de Meta: firma cada POST del webhook (X-Hub-Signature-256). */
    appSecret: env.IG_APP_SECRET ?? '',
  },
};

export const modo = () => (config.apifyToken ? 'real' : 'demo') as 'real' | 'demo';

function aplicar(v: Valores) {
  config.apifyToken = v.apifyToken.trim();
  config.presupuestoMensualUsd = Number(v.presupuesto) || 5;
  config.envioActivo = v.envioActivo === 'true';
  config.desarrollo = v.modoApp === 'desarrollo';
  Object.assign(config.twenty, { url: v.twentyUrl.trim(), token: v.twentyToken.trim() });
  Object.assign(config.smtp, { host: v.smtpHost.trim(), puerto: Number(v.smtpPuerto) || 465, usuario: v.smtpUsuario.trim(), clave: v.smtpClave, remitente: v.smtpRemitente.trim() });
  // Si no se rellena el buzón, se usan el usuario y la clave del correo de salida.
  Object.assign(config.imap, {
    host: v.imapHost.trim(), puerto: Number(v.imapPuerto) || 993,
    usuario: v.imapUsuario.trim() || v.smtpUsuario.trim(), clave: v.imapClave || v.smtpClave,
  });
}

// --- Almacén en disco ---------------------------------------------------------------------------------------------

type Cifrado = { cifrar(t: string): string; descifrar(t: string): string };
const cripto: { actual?: Cifrado } = {};
/** La app de escritorio lo pone con safeStorage (clave del sistema); sin él, las claves se guardan en claro. */
export const usarCifrado = (c: Cifrado) => { cripto.actual = c; };

const ruta = () => env.AJUSTES_PATH ?? fileURLToPath(new URL('../data/ajustes.json', import.meta.url));

function leerArchivo(): Partial<Valores> {
  if (!existsSync(ruta())) return {};
  try {
    const crudo = JSON.parse(readFileSync(ruta(), 'utf8')) as Record<string, unknown>;
    const r: Partial<Valores> = {};
    for (const k of CAMPOS) {
      const t = crudo[k];
      if (typeof t !== 'string') continue;
      r[k] = t.startsWith('enc:') ? (cripto.actual?.descifrar(t.slice(4)) ?? '') : t;
    }
    return r;
  } catch {
    return {}; // archivo corrupto: se ignora y la app arranca con los valores por defecto
  }
}

/** Valores efectivos (archivo sobre entorno). */
export const valoresActuales = (): Valores => ({ ...deEntorno(), ...leerArchivo() });

/** Lee el archivo de ajustes y lo aplica. Llamar una vez al arrancar, después de `usarCifrado`. */
export const cargarAjustes = () => aplicar(valoresActuales());

/** Error de validación que el servidor devuelve como 400. */
export class ErrorAjustes extends Error {}

/**
 * Guarda cambios parciales. Un secreto vacío o ausente no se toca (la pantalla nunca recibe las claves);
 * `null` borra el valor.
 */
export function guardarAjustes(cambios: Partial<Record<Campo, string | null>>) {
  const nuevo = valoresActuales();
  for (const k of CAMPOS) {
    const c = cambios[k];
    if (c === undefined) continue;
    if (c === null) { nuevo[k] = ''; continue; }
    if (typeof c !== 'string') throw new ErrorAjustes(`Valor no válido en ${k}.`);
    if (SECRETOS.has(k) && c === '') continue;
    nuevo[k] = c;
  }
  if (!(Number(nuevo.presupuesto) >= 0)) throw new ErrorAjustes('El presupuesto tiene que ser un número (0 o más).');
  for (const k of ['smtpPuerto', 'imapPuerto'] as const)
    if (!Number.isInteger(Number(nuevo[k])) || Number(nuevo[k]) < 1 || Number(nuevo[k]) > 65535) throw new ErrorAjustes('El puerto tiene que estar entre 1 y 65535.');
  if (nuevo.envioActivo !== 'true' && nuevo.envioActivo !== 'false') throw new ErrorAjustes('Envío activo: true o false.');

  if (nuevo.modoApp !== 'produccion' && nuevo.modoApp !== 'desarrollo') throw new ErrorAjustes('Modo: produccion o desarrollo.');

  const salida: Record<string, string> = {};
  for (const k of CAMPOS) salida[k] = SECRETOS.has(k) && nuevo[k] && cripto.actual ? 'enc:' + cripto.actual.cifrar(nuevo[k]) : nuevo[k];
  mkdirSync(dirname(ruta()), { recursive: true });
  writeFileSync(ruta(), JSON.stringify(salida, null, 2));
  aplicar(nuevo);
}
