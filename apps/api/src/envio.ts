// Envío de los mensajes aprobados. Mientras ENVIO_ACTIVO no sea "true", todo se SIMULA:
// se registra en el CRM como "simulado" y no sale nada (pendiente de aprobación de marketing).
import nodemailer from 'nodemailer';
import type { Borrador } from '@glowpilot/core';
import { config } from './config.ts';
import { crm } from './crm.ts';

export type EstadoEnvio = 'enviado' | 'simulado' | 'manual' | 'error' | 'bloqueado';
export interface ResultadoEnvio {
  placeId: string;
  canal: Borrador['canal'];
  estado: EstadoEnvio;
  detalle: string;
  /** Para Instagram: perfil a abrir para pegar el mensaje a mano. */
  url?: string;
}

const transporte = () =>
  nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.puerto,
    secure: config.smtp.puerto === 465,
    auth: { user: config.smtp.usuario, pass: config.smtp.clave },
  });

export async function enviar(envios: Borrador[]): Promise<ResultadoEnvio[]> {
  const bloqueados = new Set(
    crm.listar().filter(c => c.etapa === 'no_contactar' || c.etapa === 'descartado').map(c => c.lugar.placeId),
  );
  const smtpListo = !!(config.smtp.host && config.smtp.usuario && config.smtp.remitente);
  const t = config.envioActivo && smtpListo ? transporte() : undefined;
  const res: ResultadoEnvio[] = [];

  for (const b of envios) {
    if (bloqueados.has(b.placeId)) {
      res.push({ placeId: b.placeId, canal: b.canal, estado: 'bloqueado', detalle: 'Está en no-contactar o descartado.' });
      continue;
    }
    if (b.canal === 'instagram') {
      // La API oficial de Instagram solo permite responder a quien te escribió antes (ventana de 24 h):
      // no hay envío automático legal de un primer mensaje. Se abre el perfil y se pega a mano.
      const url = b.destino.startsWith('http') ? b.destino : `https://www.instagram.com/${b.destino.replace(/^@/, '')}`;
      crm.registrar({ placeId: b.placeId, tipo: config.envioActivo ? 'nota' : 'simulado', canal: 'instagram', detalle: 'DM preparado para envío manual:\n' + b.cuerpo });
      res.push({ placeId: b.placeId, canal: 'instagram', estado: 'manual', detalle: 'Abre el perfil, pega el mensaje y márcalo como enviado.', url });
      continue;
    }
    if (!t) {
      crm.registrar({ placeId: b.placeId, tipo: 'simulado', canal: 'correo', detalle: `Para: ${b.destino}\nAsunto: ${b.asunto}\n\n${b.cuerpo}` });
      res.push({
        placeId: b.placeId, canal: 'correo', estado: 'simulado',
        detalle: config.envioActivo ? 'Falta configurar el correo de salida (pestaña Ajustes).' : 'Envío desactivado (se activa en la pestaña Ajustes).',
      });
      continue;
    }
    try {
      const info = await t.sendMail({ from: config.smtp.remitente, to: b.destino, subject: b.asunto, text: b.cuerpo });
      crm.registrar({ placeId: b.placeId, tipo: 'enviado', canal: 'correo', detalle: `Asunto: ${b.asunto}\n\n${b.cuerpo}`, messageId: info.messageId });
      res.push({ placeId: b.placeId, canal: 'correo', estado: 'enviado', detalle: `Enviado a ${b.destino}` });
    } catch (e) {
      res.push({ placeId: b.placeId, canal: 'correo', estado: 'error', detalle: (e as Error).message });
    }
  }
  return res;
}
