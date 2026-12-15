import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { borrador, ETAPAS, estimarCoste, type Borrador, type Etapa, type Lugar } from '@glowpilot/core';
import { probarTwenty, sincronizarTodo, twentyListo } from './twenty.ts';
import { buscar, ErrorPresupuesto, ErrorSinToken, type PeticionBusqueda } from './busqueda.ts';
import { CAMPOS, cargarAjustes, config, ErrorAjustes, guardarAjustes, modo, SECRETOS, valoresActuales, type Campo } from './config.ts';
import { crm, type Actividad } from './crm.ts';
import { db, gastoDelMes } from './db.ts';
import { enviar } from './envio.ts';
import { arrancarSondeoBuzon, mensajeInstagram, respuestasSinAsignar, revisarBuzon } from './respuestas.ts';

cargarAjustes();

const app = Fastify({ logger: { level: 'warn' } });

// Guardamos el cuerpo crudo para poder comprobar la firma de Meta en el webhook.
app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
  (req as { rawBody?: string }).rawBody = body as string;
  try { done(null, body ? JSON.parse(body as string) : {}); } catch (e) { done(e as Error, undefined); }
});

const firmaMetaValida = (raw: string | undefined, firma: string | undefined) => {
  if (!config.instagram.appSecret || !raw || !firma) return false;
  const esperada = 'sha256=' + createHmac('sha256', config.instagram.appSecret).update(raw).digest('hex');
  return esperada.length === firma.length && timingSafeEqual(Buffer.from(esperada), Buffer.from(firma));
};

const lugar = (placeId: string) => {
  const r = db.prepare(`SELECT datos FROM lugares WHERE place_id = ?`).get(placeId) as { datos: string } | undefined;
  return r && (JSON.parse(r.datos) as Lugar);
};

function validarBusqueda(b: Partial<PeticionBusqueda>): string | undefined {
  if (!b.zona?.centro || typeof b.zona.centro.lat !== 'number' || typeof b.zona.centro.lng !== 'number') return 'Falta la zona.';
  if (!(b.zona.radioKm > 0 && b.zona.radioKm <= 15)) return 'El radio tiene que estar entre 0 y 15 km.';
  if (!Array.isArray(b.nichos) || !b.nichos.length) return 'Elige al menos un nicho.';
  if (!(Number.isInteger(b.maxPorNicho) && b.maxPorNicho! >= 1 && b.maxPorNicho! <= 100)) return 'Resultados por nicho: entre 1 y 100.';
}

app.get('/api/estado', async () => ({
  modo: modo(),
  desarrollo: config.desarrollo,
  envioActivo: config.envioActivo,
  smtpConfigurado: !!config.smtp.host,
  gastoMesUsd: gastoDelMes(),
  presupuestoMensualUsd: config.presupuestoMensualUsd,
}));

app.post<{ Body: PeticionBusqueda }>('/api/estimar', async req => ({ ...estimarCoste(req.body), ...(config.desarrollo ? { maps: 0, instagram: 0, total: 0 } : {}), modo: config.desarrollo ? 'desarrollo' : modo() }));

app.post<{ Body: PeticionBusqueda }>('/api/buscar', async (req, reply) => {
  const error = validarBusqueda(req.body);
  if (error) return reply.code(400).send({ error });
  try {
    return await buscar(req.body);
  } catch (e) {
    if (e instanceof ErrorPresupuesto) return reply.code(402).send({ error: e.message });
    if (e instanceof ErrorSinToken) return reply.code(400).send({ error: e.message });
    throw e;
  }
});

app.post<{ Body: { placeIds: string[] } }>('/api/borradores', async req =>
  req.body.placeIds.map(id => {
    const l = lugar(id);
    const opciones = l ? (['correo', 'instagram'] as const).map(c => borrador(l, c)).filter((b): b is Borrador => !!b) : [];
    return { placeId: id, nombre: l?.nombre ?? id, telefono: l?.telefono, opciones, sinAngulo: !opciones.length };
  }),
);

app.post<{ Body: { envios: Borrador[] } }>('/api/enviar', async req => enviar(req.body.envios ?? []));

app.get('/api/crm', async () => ({ contactos: crm.listar(), sinAsignar: respuestasSinAsignar(), etapas: ETAPAS }));

app.post<{ Params: { placeId: string }; Body: { etapa: Etapa } }>('/api/crm/:placeId/etapa', async (req, reply) => {
  if (!ETAPAS.includes(req.body.etapa)) return reply.code(400).send({ error: 'Etapa no válida.' });
  crm.cambiarEtapa(req.params.placeId, req.body.etapa);
  crm.registrar({ placeId: req.params.placeId, tipo: 'etapa', detalle: req.body.etapa });
  return { ok: true };
});

app.post<{ Params: { placeId: string }; Body: Omit<Actividad, 'placeId'> }>('/api/crm/:placeId/actividad', async req => {
  crm.registrar({ ...req.body, placeId: req.params.placeId });
  return { ok: true };
});

// Las claves (Apify, correo) nunca salen hacia la pantalla: solo se informa de si están puestas.
app.get('/api/ajustes', async () => {
  const v = valoresActuales();
  return {
    valores: Object.fromEntries(CAMPOS.filter(k => !SECRETOS.has(k)).map(k => [k, v[k]])),
    secretosPuestos: Object.fromEntries(CAMPOS.filter(k => SECRETOS.has(k)).map(k => [k, !!v[k]])),
  };
});

app.put<{ Body: Partial<Record<Campo, string | null>> }>('/api/ajustes', async (req, reply) => {
  try {
    guardarAjustes(Object.fromEntries(Object.entries(req.body ?? {}).filter(([k]) => (CAMPOS as readonly string[]).includes(k))));
  } catch (e) {
    if (e instanceof ErrorAjustes) return reply.code(400).send({ error: e.message });
    throw e;
  }
  revisarBuzon().catch(() => {});
  return { ok: true };
});

app.post('/api/twenty/probar', async (_req, reply) => {
  if (!twentyListo()) return reply.code(400).send({ error: 'Falta la URL o la clave de API de Twenty (Ajustes).' });
  try { return await probarTwenty(); } catch (e) { return reply.code(502).send({ error: (e as Error).message }); }
});
app.post('/api/twenty/sincronizar', async (_req, reply) =>
  twentyListo() ? sincronizarTodo() : reply.code(400).send({ error: 'Falta la URL o la clave de API de Twenty (Ajustes).' }));

app.post('/api/crm/revisar-buzon', async () => revisarBuzon());

// Webhook de Meta: verificación (GET) y mensajes entrantes de Instagram (POST).
app.get<{ Querystring: Record<string, string> }>('/webhooks/instagram', async (req, reply) =>
  req.query['hub.verify_token'] && req.query['hub.verify_token'] === config.instagram.webhookVerifyToken
    ? reply.send(req.query['hub.challenge'])
    : reply.code(403).send('token no válido'),
);
app.post('/webhooks/instagram', async (req, reply) => {
  if (!firmaMetaValida((req as { rawBody?: string }).rawBody, req.headers['x-hub-signature-256'] as string | undefined))
    return reply.code(401).send({ error: 'firma no válida' });
  return { guardados: mensajeInstagram(req.body as never) };
});

// WEB_DIR (app de escritorio): la API sirve también la web ya compilada.
if (process.env.WEB_DIR) await app.register(fastifyStatic, { root: process.env.WEB_DIR });

await app.listen({ port: config.puerto, host: '127.0.0.1' });
/** Puerto real (con PORT=0 lo elige el sistema, así no choca con nada). */
export const puerto = (app.server.address() as { port: number }).port;
console.log(`API en http://127.0.0.1:${puerto} · modo ${modo()} · envío ${config.envioActivo ? 'ACTIVO' : 'simulado'}`);
arrancarSondeoBuzon();
