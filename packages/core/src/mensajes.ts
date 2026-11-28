// Borradores de primer contacto con el tono aprobado: dato real -> tiempo y calidad de vida -> GlowPilot -> pregunta de sí o no.
// Sin dato real no hay mensaje (devuelve null = "sin ángulo", se queda para llamada).
import { correoGenerico } from './puntuar.ts';
import type { Borrador, Canal, Lugar } from './tipos.ts';

const WHATSAPP = /wa\.me|whatsapp|wa\.link|beedigital/i;

/** "Uñas Ejemplo | Salon de uñas Alicante" -> "Uñas Ejemplo" */
export const nombreCorto = (n: string) => n.split(/\s+[|·–-]\s+|\s*\(/)[0].trim();

const fmt = (r: number) => r.toFixed(1).replace('.', ',');

export function borrador(l: Lugar, canal: Canal): Borrador | null {
  const destino = canal === 'correo' ? l.correos.find(c => !correoGenerico(c)) ?? l.correos[0] : l.instagram;
  if (!destino) return null;
  const tieneRating = l.rating != null && l.resenas != null;
  const bioWhatsApp = !!l.bioInstagram && WHATSAPP.test(`${l.bioInstagram.texto} ${l.bioInstagram.enlace ?? ''}`);
  const googleWhatsApp = l.enlacesReserva.some(u => WHATSAPP.test(u));
  if (!tieneRating && !bioWhatsApp) return null;

  const nombre = nombreCorto(l.nombre);
  const datoRating = tieneRating ? `${nombre} tiene un ${fmt(l.rating!)} con ${l.resenas} reseñas en Google` : '';
  let apertura: string, angulo: string;
  if (canal === 'instagram' && bioWhatsApp) {
    apertura = `Hola, vi en tu bio que las citas van por WhatsApp${tieneRating ? ` y que tienes un ${fmt(l.rating!)} con ${l.resenas} reseñas en Google` : ''}.`;
    angulo = `bio de Instagram: reserva por WhatsApp${tieneRating ? `; ${fmt(l.rating!)}★ con ${l.resenas} reseñas` : ''}`;
  } else if (tieneRating) {
    const whatsapp = googleWhatsApp || bioWhatsApp;
    apertura = `Hola, vi que ${datoRating}${whatsapp ? ' y que las citas se piden por WhatsApp' : ''}.`;
    angulo = `${fmt(l.rating!)}★ con ${l.resenas} reseñas en Google${whatsapp ? '; reserva por WhatsApp' : ''}`;
  } else return null;

  const puente = googleWhatsApp || bioWhatsApp
    ? 'Eso suele significar contestar mensajes entre clienta y clienta, y seguir al llegar a casa.'
    : 'Con ese volumen de clientas, cuadrar cada cita a mano se come mucho tiempo.';
  const valor = 'Con GlowPilot ese rato vuelve a ser tuyo: tus clientas reservan solas desde Instagram o WhatsApp y les llega el recordatorio sin que toques el móvil.';

  if (canal === 'instagram')
    return { placeId: l.placeId, canal, destino, cuerpo: `${apertura}\n\n${puente} ${valor}\n\n¿Te enseño cómo quedaría en tu perfil?`, angulo };
  return {
    placeId: l.placeId, canal, destino,
    asunto: 'Tu agenda sin depender del móvil',
    asuntoAlternativo: '¿Cuánto tiempo te come el WhatsApp?',
    cuerpo: `${apertura}\n\n${puente} ${valor}\n\n¿Te cuento cómo?\n\n[tu nombre]`,
    angulo,
  };
}

export const contarPalabras = (s: string) => s.replace('[tu nombre]', '').trim().split(/\s+/).filter(Boolean).length;
