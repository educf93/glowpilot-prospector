// Sincronización en un solo sentido hacia Twenty (CRM open source): el CRM local sigue siendo la fuente de verdad.
// Cada local es una Empresa (clave: campo personalizado placeId) con una Oportunidad cuyo stage sigue la etapa de GlowPilot.
import { evaluar, type Etapa, type Lugar } from '@glowpilot/core';
import { config } from './config.ts';
import { db } from './db.ts';

const STAGE: Partial<Record<Etapa, string>> = { nuevo: 'NEW', contactado: 'SCREENING', respondio: 'MEETING', llamada: 'PROPOSAL', cliente: 'CUSTOMER' };

export const twentyListo = () => !!(config.twenty.url && config.twenty.token);

async function tw<T = any>(metodo: string, ruta: string, body?: unknown): Promise<T> {
  const r = await fetch(config.twenty.url.replace(/\/$/, '') + '/rest' + ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${config.twenty.token}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Twenty ${r.status}: ${JSON.stringify(datos).slice(0, 200)}`);
  return datos as T;
}

const buscarPor = async (recurso: 'companies' | 'opportunities', filtro: string) =>
  (await tw<{ data: Record<string, any[]> }>('GET', `/${recurso}?limit=1&filter=${encodeURIComponent(filtro)}`)).data[recurso]?.[0];

/** Crea o actualiza la empresa y su oportunidad. Devuelve ids para colgar notas. */
async function asegurar(placeId: string, etapa: Etapa) {
  const fila = db.prepare(`SELECT datos FROM lugares WHERE place_id = ?`).get(placeId) as { datos: string } | undefined;
  if (!fila) throw new Error('Negocio no guardado en GlowPilot');
  const l = JSON.parse(fila.datos) as Lugar;
  const ev = evaluar(l);
  const empresa = {
    name: l.nombre,
    placeId: l.placeId,
    instagram: l.instagram ?? '',
    telefono: l.telefono ?? '',
    grado: ev.grado ?? '',
    puntuacion: ev.puntuacion,
    address: { addressStreet1: l.direccion ?? '', addressCity: l.ciudad ?? '', addressLat: l.lat, addressLng: l.lng },
    ...(l.web ? { domainName: { primaryLinkUrl: l.web } } : {}),
  };
  let c = await buscarPor('companies', `placeId[eq]:${JSON.stringify(placeId)}`);
  if (c) await tw('PATCH', `/companies/${c.id}`, empresa);
  else c = (await tw<{ data: { createCompany: { id: string } } }>('POST', '/companies', empresa)).data.createCompany;

  const stage = STAGE[etapa];
  let o = await buscarPor('opportunities', `companyId[eq]:${JSON.stringify(c.id)}`);
  const cambios = { etapaGlowpilot: etapa, ...(stage ? { stage } : {}) };
  if (o) await tw('PATCH', `/opportunities/${o.id}`, cambios);
  else o = (await tw<{ data: { createOpportunity: { id: string } } }>('POST', '/opportunities', { name: l.nombre, companyId: c.id, stage: 'NEW', ...cambios })).data.createOpportunity;
  return { companyId: c.id as string, opportunityId: o.id as string };
}

async function nota(ids: { companyId: string; opportunityId: string }, titulo: string, texto: string) {
  const n = (await tw<{ data: { createNote: { id: string } } }>('POST', '/notes', { title: titulo, bodyV2: { markdown: texto } })).data.createNote;
  await tw('POST', '/noteTargets', { noteId: n.id, targetCompanyId: ids.companyId });
  await tw('POST', '/noteTargets', { noteId: n.id, targetOpportunityId: ids.opportunityId });
}

const etapaDe = (placeId: string) =>
  ((db.prepare(`SELECT etapa FROM contactos WHERE place_id = ?`).get(placeId) as { etapa: Etapa } | undefined)?.etapa ?? 'nuevo');

/** Se llama sin await desde el CRM local: un fallo de Twenty nunca debe romper un envío. */
export function empujar(placeId: string, actividad?: { tipo: string; canal?: string; detalle?: string }) {
  if (!twentyListo()) return;
  asegurar(placeId, etapaDe(placeId))
    .then(ids => actividad && actividad.tipo !== 'etapa' ? nota(ids, `${actividad.tipo}${actividad.canal ? ' · ' + actividad.canal : ''}`, actividad.detalle ?? '') : undefined)
    .catch(e => console.error('[twenty]', (e as Error).message));
}

/** Empuja todos los contactos que ya están en el CRM local (conexión inicial). */
export async function sincronizarTodo() {
  const ids = (db.prepare(`SELECT place_id FROM contactos`).all() as { place_id: string }[]).map(r => r.place_id);
  let ok = 0; const errores: string[] = [];
  for (const id of ids) {
    try { await asegurar(id, etapaDe(id)); ok++; } catch (e) { errores.push((e as Error).message); }
  }
  return { total: ids.length, ok, errores: errores.slice(0, 3) };
}

export const probarTwenty = async () => { await tw('GET', '/companies?limit=1'); return { ok: true }; };
