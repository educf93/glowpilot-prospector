// Reglas de perfil-cliente.md convertidas en código. Si cambia el perfil, se cambia aquí.
import type { Canal, Evaluacion, Grado, Lugar } from './tipos.ts';

export const PROVEEDORES_RESERVA =
  /booksy|fresha|treatwell|uala\.|alteg\.?io|yclients|bewe|koibox|flowww|planity|timp\.|reservio|setmore|simplybook|salonized|phorest|goldie|vagaro|mindbody|calendly|easyweek|noona|weibook|citaplanner|bookitit|tucita\.online/i;
const CADENAS = /oh my cut|guarner|marco aldany|llongueras|nails factory|jean louis david|condiodo|dorsia|enea cl/i;
const SECTOR = /peluquer|barber|estética|estetica|esteticista|manicura|uñas|unas|nail|estilista|belleza|pestañas|cejas|maquill|bienestar/i;
const FUERA_SECTOR = /clínica|clinica|cirugía|mascota|canin|centro comercial|depilación láser|masaj|medicina|dra\./i;
const LOW_COST = /expr[eé]s|low ?cost|sin cita/i;
const WHATSAPP = /wa\.me|whatsapp|wa\.link|beedigital/i;
const RESERVA_PROPIA = /reservas?\b|citas?-online|reserva-tu-cita|pide-tu-cita/i;
const CORREO_GENERICO = /^(info|hola|contacto|centro|clientes|admin|administracion|reservas|citas|recepcion)@/i;

export const esMovil = (tel?: string) => !!tel && /(^|\s|\+34\s?)[67]\d{2}/.test(tel.replace(/[^\d+ ]/g, ''));
export const esRedSocial = (url?: string) => !!url && /instagram\.com|facebook\.com|linktr\.ee|tiktok\.com/i.test(url);
export const correoGenerico = (c: string) => CORREO_GENERICO.test(c);

function motivoDescarte(l: Lugar): string | undefined {
  const enlaces = [...l.enlacesReserva, l.web ?? '', l.bioInstagram?.enlace ?? ''].join(' ');
  const proveedor = enlaces.match(PROVEEDORES_RESERVA)?.[0];
  if (proveedor) return `usa app de reservas (${proveedor.replace(/\.$/, '')})`;
  const propia = l.enlacesReserva.find(u => RESERVA_PROPIA.test(u) && !WHATSAPP.test(u));
  if (propia) return 'tiene sistema de reservas online propio';
  if (l.cerrado) return 'cerrado';
  if (CADENAS.test(l.nombre)) return 'cadena o franquicia';
  // Google a veces pone "Centro comercial" a una peluquería que está dentro de uno: manda el nombre.
  if (FUERA_SECTOR.test(l.nombre) || (FUERA_SECTOR.test(l.categoria) && !SECTOR.test(l.nombre))) return 'fuera del sector';
  if (!SECTOR.test(l.categoria) && !SECTOR.test(l.nombre)) return 'fuera del sector';
  if (LOW_COST.test(l.nombre)) return 'low cost';
  if (l.rating == null || l.rating < 4.4) return `rating ${l.rating ?? 'sin dato'} < 4,4`;
  if (l.resenas == null || l.resenas < 50) return `${l.resenas ?? 0} reseñas < 50`;
  if (l.resenas > 400) return 'más de 400 reseñas';
  if (!l.telefono) return 'sin teléfono';
  return undefined;
}

export function evaluar(l: Lugar): Evaluacion {
  const movil = esMovil(l.telefono) || esMovil(l.bioInstagram?.texto);
  const correoBueno = l.correos.some(c => !correoGenerico(c));
  const canales: Canal[] = [...(l.correos.length ? (['correo'] as const) : []), ...(l.instagram ? (['instagram'] as const) : [])];
  const motivo = motivoDescarte(l);
  if (motivo) return { califica: false, motivoDescarte: motivo, puntuacion: 0, senales: [], movil, canales };

  const rating = l.rating!, resenas = l.resenas!;
  const reservaWhatsApp = [...l.enlacesReserva, l.bioInstagram?.enlace ?? '', l.bioInstagram?.texto ?? ''].some(u => WHATSAPP.test(u));
  const sinWeb = !l.web || esRedSocial(l.web);
  const senales = [
    `${l.categoria}`,
    `${String(rating).replace('.', ',')}★ con ${resenas} reseñas`,
    'sin app de reservas en Google',
    ...(l.bioInstagram ? ['bio de Instagram sin app de reservas'] : []),
    ...(reservaWhatsApp ? ['reserva por WhatsApp (gestión manual)'] : []),
    ...(movil ? ['móvil para WhatsApp'] : ['solo teléfono fijo']),
    ...(l.instagram ? ['tiene Instagram'] : []),
    ...(sinWeb ? ['sin web propia'] : []),
  ];

  // ponytail: pesos a ojo según el perfil; recalibrar con correos/analizar.js cuando haya respuestas reales
  const puntuacion = Math.round(
    ((rating - 4.4) / 0.6) * 30 +
      (Math.log(resenas / 50) / Math.log(400 / 50)) * 20 +
      (movil ? 15 : 0) +
      (l.instagram ? 10 : 0) +
      (reservaWhatsApp ? 15 : 0) +
      (sinWeb ? 5 : 0) +
      (l.bioInstagram ? 5 : 0),
  );
  const contactoBueno = movil || !!l.instagram || correoBueno;
  const grado: Grado = !contactoBueno ? 'B' : puntuacion < 25 ? 'C' : 'A';
  return { califica: true, puntuacion: Math.max(0, Math.min(100, puntuacion)), grado, senales, movil, canales };
}

/** Distancia en km entre dos puntos (haversine). */
export function distanciaKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ordena de mayor a menor prioridad; los descartados al final. */
export const ordenar = <T extends { evaluacion: Evaluacion }>(rs: T[]) =>
  [...rs].sort((a, b) => Number(b.evaluacion.califica) - Number(a.evaluacion.califica) || b.evaluacion.puntuacion - a.evaluacion.puntuacion);
