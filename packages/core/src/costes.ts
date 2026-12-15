// Tarifas del plan gratuito de Apify (consultadas el 2026-09-23). Si cambia el plan, se actualizan aquí.
export const TARIFAS = {
  lugar: 0.004, // compass/crawler-google-places: por local
  detalle: 0.002, // página de detalle (botón "Reservar")
  filtro: 0.001, // por local y por filtro (estrellas, cerrados)
  contactos: 0.002, // add-on de contactos desde la web del local
  perfilInstagram: 0.0026, // apify/instagram-profile-scraper
  arranque: 0.001,
};

import type { Canal } from './tipos.ts';

export interface ParametrosBusqueda {
  nichos: string[];
  maxPorNicho: number;
  revisarInstagram: boolean;
  /** Add-on del actor que lee la web de cada local buscando correo e Instagram. */
  buscarCorreos?: boolean;
  /** Redes por las que se quiere contactar: solo salen locales con al menos una. Vacío o ausente = todas. */
  canales?: Canal[];
}

/** Coste máximo en USD: supone que cada nicho llena su cupo y que todos tienen Instagram. */
export function estimarCoste(p: ParametrosBusqueda) {
  const lugares = p.nichos.length * p.maxPorNicho;
  const porLugar = TARIFAS.lugar + TARIFAS.detalle + 2 * TARIFAS.filtro + (p.buscarCorreos ? TARIFAS.contactos : 0);
  const maps = lugares * porLugar + TARIFAS.arranque;
  // ponytail: suponemos que ~60 % califica y tiene Instagram; se revisa solo a esos
  const instagram = p.revisarInstagram && (p.canales?.includes('instagram') ?? true) ? Math.ceil(lugares * 0.6) * TARIFAS.perfilInstagram + TARIFAS.arranque : 0;
  return { lugares, maps: redondear(maps), instagram: redondear(instagram), total: redondear(maps + instagram) };
}

const redondear = (n: number) => Math.round(n * 1000) / 1000;
