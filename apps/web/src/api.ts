import type { Borrador, Etapa, Lugar, ParametrosBusqueda, Resultado, Zona } from '@glowpilot/core';

async function pedir<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  const r = await fetch(url, body === undefined ? undefined : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((datos as { error?: string }).error ?? `Error ${r.status}`);
  return datos as T;
}

export interface Estado { modo: 'demo' | 'real'; desarrollo: boolean; envioActivo: boolean; smtpConfigurado: boolean; gastoMesUsd: number; presupuestoMensualUsd: number }
export interface Estimacion { lugares: number; maps: number; instagram: number; total: number; modo: string }
export interface Busqueda extends ParametrosBusqueda { zona: Zona }
export interface FichaBorradores { placeId: string; nombre: string; telefono?: string; opciones: Borrador[]; sinAngulo: boolean }
export interface ResultadoEnvio { placeId: string; canal: 'correo' | 'instagram'; estado: string; detalle: string; url?: string }
export interface ActividadCrm { tipo: string; canal?: string; detalle?: string; fecha: string }
export interface ContactoCrm { lugar: Lugar; etapa: Etapa; actualizado: string; actividades: ActividadCrm[] }

export interface Ajustes { valores: Record<string, string>; secretosPuestos: Record<string, boolean> }

export const api = {
  ajustes: () => pedir<Ajustes>('/api/ajustes'),
  guardarAjustes: (cambios: Record<string, string | null>) => pedir<{ ok: true }>('/api/ajustes', cambios, 'PUT'),
  estado: () => pedir<Estado>('/api/estado'),
  estimar: (b: Busqueda) => pedir<Estimacion>('/api/estimar', b),
  buscar: (b: Busqueda) => pedir<{ resultados: Resultado[]; costeUsd: number; modo: string }>('/api/buscar', b),
  borradores: (placeIds: string[]) => pedir<FichaBorradores[]>('/api/borradores', { placeIds }),
  enviar: (envios: Borrador[]) => pedir<ResultadoEnvio[]>('/api/enviar', { envios }),
  crm: () => pedir<{ contactos: ContactoCrm[]; sinAsignar: ActividadCrm[]; etapas: Etapa[] }>('/api/crm'),
  cambiarEtapa: (placeId: string, etapa: Etapa) => pedir(`/api/crm/${encodeURIComponent(placeId)}/etapa`, { etapa }),
  actividad: (placeId: string, a: { tipo: string; canal?: string; detalle?: string }) => pedir(`/api/crm/${encodeURIComponent(placeId)}/actividad`, a),
  probarTwenty: () => pedir<{ ok: true }>('/api/twenty/probar', {}),
  sincronizarTwenty: () => pedir<{ total: number; ok: number; errores: string[] }>('/api/twenty/sincronizar', {}),
  revisarBuzon: () => pedir<{ revisados: number; enlazados: number }>('/api/crm/revisar-buzon', {}),
};
