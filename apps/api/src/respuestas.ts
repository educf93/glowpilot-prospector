// Respuestas que actualizan el CRM: correo (IMAP) e Instagram (webhook de Meta).
import { ImapFlow } from 'imapflow';
import { config } from './config.ts';
import { crm } from './crm.ts';
import { db } from './db.ts';

const yaProcesado = (messageId: string) => !!db.prepare(`SELECT 1 FROM actividades WHERE message_id = ?`).get(messageId);
const REBOTE = /mailer-daemon|postmaster|mail delivery|undeliverable|no se pudo entregar/i;

/** Lee el buzón y enlaza cada respuesta con el correo que la originó (cabeceras In-Reply-To / References). */
export async function revisarBuzon() {
  if (!config.imap.host || !config.imap.usuario) return { revisados: 0, enlazados: 0 };
  const cliente = new ImapFlow({
    host: config.imap.host, port: config.imap.puerto, secure: true,
    auth: { user: config.imap.usuario, pass: config.imap.clave }, logger: false,
  });
  await cliente.connect();
  let revisados = 0, enlazados = 0;
  const lock = await cliente.getMailboxLock('INBOX');
  try {
    const desde = new Date(Date.now() - 14 * 864e5);
    for await (const m of cliente.fetch({ since: desde }, { envelope: true, headers: ['references', 'in-reply-to'] })) {
      revisados++;
      const id = m.envelope?.messageId;
      if (!id || yaProcesado(id)) continue;
      const cabeceras = m.headers?.toString() ?? '';
      const referencias = [...cabeceras.matchAll(/<[^>]+>/g)].map(x => x[0]);
      const placeId = crm.placeIdPorMensaje(referencias);
      if (!placeId) continue;
      const remitente = m.envelope?.from?.[0]?.address ?? '';
      const rebote = REBOTE.test(remitente) || REBOTE.test(m.envelope?.subject ?? '');
      crm.registrar({
        placeId, tipo: rebote ? 'rebote' : 'respuesta', canal: 'correo', messageId: id,
        detalle: `${remitente}: ${m.envelope?.subject ?? ''}`,
      });
      enlazados++;
    }
  } finally {
    lock.release();
    await cliente.logout();
  }
  return { revisados, enlazados };
}

let sondeo: NodeJS.Timeout | undefined;
/** Siempre en marcha: si no hay buzón configurado no hace nada, y si se configura luego en Ajustes lo recoge solo. */
export function arrancarSondeoBuzon(minutos = 5) {
  if (sondeo) return;
  const tick = () => revisarBuzon().catch(e => console.error('[imap]', (e as Error).message));
  tick();
  sondeo = setInterval(tick, minutos * 60_000);
}

/**
 * Webhook de Instagram Messaging (Meta). Meta solo envía el ID interno del usuario (IGSID), no su @,
 * así que los mensajes se guardan como "sin asignar" hasta enlazarlos con un negocio.
 */
export function mensajeInstagram(cuerpo: { entry?: { messaging?: { sender?: { id: string }; message?: { text?: string; mid?: string } }[] }[] }) {
  let n = 0;
  for (const e of cuerpo.entry ?? [])
    for (const m of e.messaging ?? []) {
      if (!m.message?.mid || yaProcesado(m.message.mid)) continue;
      db.prepare(`INSERT INTO actividades (place_id, tipo, canal, detalle, message_id, fecha) VALUES ('sin_asignar', 'respuesta', 'instagram', ?, ?, ?)`)
        .run(`IGSID ${m.sender?.id}: ${m.message.text ?? ''}`, m.message.mid, new Date().toISOString());
      n++;
    }
  return n;
}

export const respuestasSinAsignar = () =>
  db.prepare(`SELECT id, canal, detalle, fecha FROM actividades WHERE place_id = 'sin_asignar' ORDER BY fecha DESC`).all();
