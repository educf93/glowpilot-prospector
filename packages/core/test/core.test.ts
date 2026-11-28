import { test } from 'node:test';
import assert from 'node:assert/strict';
import { borrador, contarPalabras, distanciaKm, estimarCoste, evaluar, nombreCorto, ordenar, type Lugar } from '../src/index.ts';

const base: Lugar = {
  placeId: 'x', nombre: 'Uñas Ejemplo | Salon de uñas Alicante', categoria: 'Salón de manicura y pedicura',
  lat: 38.368, lng: -0.434, telefono: '+34 600 00 00 00', rating: 4.9, resenas: 220, enlacesReserva: [], correos: [],
};

test('califica un salón que cumple el perfil y le da grado A con móvil', () => {
  const e = evaluar(base);
  assert.equal(e.califica, true);
  assert.equal(e.grado, 'A');
  assert.ok(e.movil);
  assert.ok(e.puntuacion > 40);
});

test('descartes del perfil', () => {
  assert.match(evaluar({ ...base, enlacesReserva: ['https://x.booksy.com/a'] }).motivoDescarte!, /booksy/i);
  assert.match(evaluar({ ...base, bioInstagram: { texto: '', enlace: 'https://reservas.koibox.cloud/x' } }).motivoDescarte!, /koibox/i);
  assert.equal(evaluar({ ...base, enlacesReserva: ['https://noirsalon.es/reservas/'] }).motivoDescarte, 'tiene sistema de reservas online propio');
  assert.equal(evaluar({ ...base, enlacesReserva: ['https://wa.me/34600000000'] }).califica, true, 'WhatsApp no es app de reservas');
  assert.match(evaluar({ ...base, rating: 4.3 }).motivoDescarte!, /4,4/);
  assert.match(evaluar({ ...base, resenas: 30 }).motivoDescarte!, /50/);
  assert.equal(evaluar({ ...base, resenas: 500 }).motivoDescarte, 'más de 400 reseñas');
  assert.equal(evaluar({ ...base, nombre: 'Oh my Cut! Centro' }).motivoDescarte, 'cadena o franquicia');
  assert.equal(evaluar({ ...base, nombre: 'Clínica Estética Luz', categoria: 'Clínica de cirugía plástica' }).motivoDescarte, 'fuera del sector');
  assert.equal(evaluar({ ...base, nombre: 'Mimadog', categoria: 'Peluquero de mascotas' }).motivoDescarte, 'fuera del sector');
  assert.equal(evaluar({ ...base, nombre: 'Peluquería Pelicos', categoria: 'Centro comercial' }).califica, true);
  assert.equal(evaluar({ ...base, telefono: undefined }).motivoDescarte, 'sin teléfono');
});

test('fijo sin Instagram ni correo bueno = grado B', () => {
  assert.equal(evaluar({ ...base, telefono: '+34 965 00 00 00' }).grado, 'B');
  assert.equal(evaluar({ ...base, telefono: '+34 965 00 00 00', correos: ['info@x.es'] }).grado, 'B', 'correo genérico no cuenta');
  assert.equal(evaluar({ ...base, telefono: '+34 965 00 00 00', instagram: 'https://instagram.com/x' }).grado, 'A');
});

test('ordenar: mejor puntuación primero y descartados al final', () => {
  const rs = [base, { ...base, placeId: 'y', rating: 4.5 }, { ...base, placeId: 'z', rating: 3 }].map(l => ({ lugar: l, evaluacion: evaluar(l) }));
  assert.deepEqual(ordenar(rs).map(r => r.lugar.placeId), ['x', 'y', 'z']);
});

test('borradores: dato real, largo y sin ángulo', () => {
  const c = borrador({ ...base, correos: ['info@ejemplo.es', 'ejemplo@gmail.com'] }, 'correo')!;
  assert.equal(c.destino, 'ejemplo@gmail.com', 'prefiere el no genérico');
  assert.match(c.cuerpo, /Uñas Ejemplo tiene un 4,9 con 220 reseñas/);
  assert.ok(contarPalabras(c.cuerpo) <= 90);
  assert.ok(c.asunto!.split(' ').length <= 6 && c.asuntoAlternativo!.split(' ').length <= 6);
  assert.equal(borrador(base, 'correo'), null, 'sin correo no hay borrador');
  assert.equal(borrador({ ...base, rating: undefined, resenas: undefined, instagram: 'https://instagram.com/x' }, 'instagram'), null, 'sin ángulo');
  const ig = borrador({ ...base, instagram: 'https://instagram.com/x', bioInstagram: { texto: 'Reserva por WhatsApp' } }, 'instagram')!;
  assert.match(ig.cuerpo, /vi en tu bio que las citas van por WhatsApp/);
});

test('utilidades', () => {
  assert.equal(nombreCorto('Peluquería Ejemplo - Playa San Juan'), 'Peluquería Ejemplo');
  assert.ok(Math.abs(distanciaKm({ lat: 38.36, lng: -0.43 }, { lat: 38.37, lng: -0.43 }) - 1.11) < 0.01);
  assert.equal(estimarCoste({ nichos: ['a', 'b'], maxPorNicho: 10, revisarInstagram: false }).total, 0.161);
});
