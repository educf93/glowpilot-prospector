// Búsqueda de negocios en una zona circular con Apify.
import { ApifyClient } from 'apify-client';
import {
  distanciaKm, esRedSocial, estimarCoste, evaluar, ordenar,
  type Lugar, type ParametrosBusqueda, type Resultado, type Zona,
} from '@glowpilot/core';
import { config, modo } from './config.ts';
import { crm } from './crm.ts';
import { apuntarGasto, gastoDelMes } from './db.ts';

export interface PeticionBusqueda extends ParametrosBusqueda {
  zona: Zona;
}

export class ErrorPresupuesto extends Error {}
export class ErrorSinToken extends Error {}

// Correos que no son del negocio: los vimos colarse desde directorios y plantillas web.
const CORREO_BASURA = /@(spa\.com|mailservice\.com|godaddy\.com|example\.|sentry|wixpress)|^dpd@|^lopd@|^filler@/i;
const limpiarCorreos = (cs: string[] = []) => [...new Set(cs.map(c => c.toLowerCase()))].filter(c => !CORREO_BASURA.test(c));
const igValido = (u?: string) => !!u && /instagram\.com\/[a-z0-9_.]+/i.test(u) && !/instagram\.com\/(https|p|reel|\d+)\b/i.test(u);

function aLugar(it: any): Lugar {
  const web: string | undefined = it.website ?? undefined;
  const instagram = [...(it.instagrams ?? []), web].find(igValido);
  return {
    placeId: it.placeId,
    nombre: it.title,
    categoria: it.categoryName ?? '',
    direccion: it.address ?? undefined,
    ciudad: it.city ?? undefined,
    lat: it.location?.lat,
    lng: it.location?.lng,
    telefono: it.phone || undefined,
    web: web && !esRedSocial(web) ? web : undefined,
    rating: it.totalScore ?? undefined,
    resenas: it.reviewsCount ?? undefined,
    enlacesReserva: [...(it.bookingLinks ?? []).map((b: { url: string }) => b.url), it.reserveTableUrl].filter(Boolean),
    correos: limpiarCorreos(it.emails),
    instagram,
    cerrado: !!(it.permanentlyClosed || it.temporarilyClosed),
  };
}

const usuarioIg = (url: string) => url.match(/instagram\.com\/([a-z0-9_.]+)/i)?.[1];

/** Sigue redirecciones de enlaces cortos de la bio (p. ej. koishort.com lleva a Koibox). */
async function resolverEnlace(url?: string) {
  if (!url) return url;
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
    return r.url || url;
  } catch {
    return url;
  }
}

async function revisarInstagram(client: ApifyClient, lugares: Lugar[]) {
  const porUsuario = new Map(lugares.filter(l => l.instagram).map(l => [usuarioIg(l.instagram!)!.toLowerCase(), l]));
  if (!porUsuario.size) return 0;
  const run = await client.actor('apify/instagram-profile-scraper').call({ usernames: [...porUsuario.keys()] });
  const { items } = await client.dataset(run.defaultDatasetId).listItems();
  for (const p of items as { username?: string; biography?: string; externalUrl?: string }[]) {
    const l = p.username && porUsuario.get(p.username.toLowerCase());
    if (l) l.bioInstagram = { texto: p.biography ?? '', enlace: await resolverEnlace(p.externalUrl) };
  }
  return (run as { usageTotalUsd?: number }).usageTotalUsd ?? 0;
}

export async function buscar(p: PeticionBusqueda): Promise<{ resultados: Resultado[]; costeUsd: number; modo: string }> {
  const excluidos = crm.excluidos();
  const dentro = (l: Lugar) => l.lat != null && distanciaKm(p.zona.centro, l) <= p.zona.radioKm && !excluidos.has(l.placeId);

  const canales = p.canales?.length ? p.canales : undefined;
  const conCanal = (rs: Resultado[]) => (canales ? rs.filter(r => r.evaluacion.canales.some(c => canales.includes(c))) : rs);

  if (config.desarrollo) {
    const lugares = crm.lugaresGuardados().filter(dentro);
    return { resultados: conCanal(ordenar(lugares.map(l => ({ lugar: l, evaluacion: evaluar(l) })))), costeUsd: 0, modo: 'desarrollo' };
  }
  if (modo() === 'demo') throw new ErrorSinToken('Para buscar hace falta el token de Apify: ponlo en la pestaña Ajustes.');

  const estimado = estimarCoste(p);
  const gastado = gastoDelMes();
  if (gastado + estimado.total > config.presupuestoMensualUsd)
    throw new ErrorPresupuesto(
      `La búsqueda costaría hasta ${estimado.total} $ y este mes ya van ${gastado} $ de ${config.presupuestoMensualUsd} $. No se ha lanzado.`,
    );

  const client = new ApifyClient({ token: config.apifyToken });
  const run = await client.actor('compass/crawler-google-places').call(
    {
      searchStringsArray: p.nichos,
      customGeolocation: { type: 'Point', coordinates: [p.zona.centro.lng, p.zona.centro.lat], radiusKm: p.zona.radioKm },
      maxCrawledPlacesPerSearch: p.maxPorNicho,
      language: 'es',
      placeMinimumStars: 'four',
      skipClosedPlaces: true,
      scrapePlaceDetailPage: true,
      scrapeContacts: !!p.buscarCorreos,
      maxReviews: 0,
      maxImages: 0,
    },
    // Tope duro en Apify: el doble de lo estimado (mínimo 0,50 $, que es lo que exige Apify).
    { maxTotalChargeUsd: Math.max(0.5, estimado.maps * 2) },
  );
  let coste = (run as { usageTotalUsd?: number }).usageTotalUsd ?? estimado.maps;
  const { items } = await client.dataset(run.defaultDatasetId).listItems();
  const vistos = new Set<string>();
  const lugares = items.map(aLugar).filter(l => !vistos.has(l.placeId) && vistos.add(l.placeId) && dentro(l));

  // Nivel 1b: bio de Instagram solo de los que ya pasan el nivel 1.
  if (p.revisarInstagram && (!canales || canales.includes('instagram'))) coste += await revisarInstagram(client, lugares.filter(l => evaluar(l).califica));

  apuntarGasto(coste, `búsqueda ${p.nichos.join(', ')} r=${p.zona.radioKm}km`);
  crm.guardarLugares(lugares);
  return { resultados: conCanal(ordenar(lugares.map(l => ({ lugar: l, evaluacion: evaluar(l) })))), costeUsd: Math.round(coste * 1000) / 1000, modo: 'real' };
}
