// CRM. Aún no se ha elegido proveedor (HubSpot, Pipedrive…), así que hay un CRM local en SQLite
// detrás de esta interfaz. Cuando se elija, se escribe otro objeto que la cumpla y se cambia `crm` abajo.
import type { Canal, Etapa, Lugar } from '@glowpilot/core';
import { ahora, db } from './db.ts';
import { empujar } from './twenty.ts';

export interface Actividad {
  placeId: string;
  tipo: 'enviado' | 'simulado' | 'respuesta' | 'rebote' | 'nota' | 'etapa';
  canal?: Canal | 'telefono';
  detalle?: string;
  messageId?: string;
}

export interface Crm {
  guardarLugares(lugares: Lugar[]): void;
  /** Todos los locales guardados en búsquedas anteriores. */
  lugaresGuardados(): Lugar[];
  registrar(a: Actividad): void;
  cambiarEtapa(placeId: string, etapa: Etapa): void;
  /** placeIds que no deben volver a salir en una búsqueda: ya contactados o en no-contactar. */
  excluidos(): Set<string>;
  /** Busca a qué negocio corresponde un Message-ID (para enlazar respuestas de correo). */
  placeIdPorMensaje(messageIds: string[]): string | undefined;
  listar(): { lugar: Lugar; etapa: Etapa; actualizado: string; actividades: (Actividad & { fecha: string })[] }[];
}

const crmLocal: Crm = {
  guardarLugares(lugares) {
    const st = db.prepare(`INSERT INTO lugares (place_id, datos, actualizado) VALUES (?, ?, ?)
      ON CONFLICT(place_id) DO UPDATE SET datos = excluded.datos, actualizado = excluded.actualizado`);
    for (const l of lugares) st.run(l.placeId, JSON.stringify(l), ahora());
  },
  lugaresGuardados() {
    return (db.prepare(`SELECT datos FROM lugares`).all() as { datos: string }[]).map(r => JSON.parse(r.datos) as Lugar);
  },
  registrar(a) {
    db.prepare(`INSERT INTO actividades (place_id, tipo, canal, detalle, message_id, fecha) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(a.placeId, a.tipo, a.canal ?? null, a.detalle ?? null, a.messageId ?? null, ahora());
    const etapa: Etapa | undefined =
      a.tipo === 'enviado' ? 'contactado' : a.tipo === 'respuesta' ? 'respondio' : undefined;
    // Una actividad nunca rebaja una etapa posterior (llamada, cliente…).
    const actual = (db.prepare(`SELECT etapa FROM contactos WHERE place_id = ?`).get(a.placeId) as { etapa: Etapa } | undefined)?.etapa;
    const orden = ['nuevo', 'contactado', 'respondio', 'llamada', 'cliente'];
    if (etapa && (!actual || (orden.includes(actual) && orden.indexOf(etapa) > orden.indexOf(actual)))) this.cambiarEtapa(a.placeId, etapa);
    else if (!actual) this.cambiarEtapa(a.placeId, 'nuevo');
  },
  cambiarEtapa(placeId, etapa) {
    db.prepare(`INSERT INTO contactos (place_id, etapa, actualizado) VALUES (?, ?, ?)
      ON CONFLICT(place_id) DO UPDATE SET etapa = excluded.etapa, actualizado = excluded.actualizado`).run(placeId, etapa, ahora());
  },
  excluidos() {
    const rows = db.prepare(`SELECT place_id FROM contactos WHERE etapa <> 'nuevo'`).all() as { place_id: string }[];
    return new Set(rows.map(r => r.place_id));
  },
  placeIdPorMensaje(ids) {
    if (!ids.length) return undefined;
    const r = db.prepare(`SELECT place_id FROM actividades WHERE message_id IN (${ids.map(() => '?').join(',')}) LIMIT 1`).get(...ids) as
      | { place_id: string } | undefined;
    return r?.place_id;
  },
  listar() {
    const rows = db.prepare(`SELECT c.place_id, c.etapa, c.actualizado, l.datos FROM contactos c JOIN lugares l USING (place_id)
      ORDER BY c.actualizado DESC`).all() as { place_id: string; etapa: Etapa; actualizado: string; datos: string }[];
    const acts = db.prepare(`SELECT place_id AS placeId, tipo, canal, detalle, message_id AS messageId, fecha FROM actividades
      WHERE place_id = ? ORDER BY fecha DESC`);
    return rows.map(r => ({
      lugar: JSON.parse(r.datos) as Lugar, etapa: r.etapa, actualizado: r.actualizado,
      actividades: acts.all(r.place_id) as unknown as (Actividad & { fecha: string })[],
    }));
  },
};

// Cada cambio se refleja también en Twenty (si está configurado), sin esperar ni romper nada si falla.
export const crm: Crm = {
  ...crmLocal,
  registrar(a) { crmLocal.registrar.call(crmLocal, a); empujar(a.placeId, a); },
  cambiarEtapa(placeId, etapa) { crmLocal.cambiarEtapa(placeId, etapa); empujar(placeId, { tipo: 'etapa' }); },
};
