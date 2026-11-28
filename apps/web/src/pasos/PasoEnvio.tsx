import { useState } from 'react';
import type { Borrador } from '@glowpilot/core';
import { api, type Estado, type ResultadoEnvio } from '../api.ts';

interface Props {
  envios: Borrador[];
  estado?: Estado;
  resultado?: ResultadoEnvio[];
  onResultado: (r: ResultadoEnvio[]) => void;
}

const ETIQUETA: Record<string, string> = {
  enviado: 'Enviado', simulado: 'Simulado', manual: 'Envío manual', error: 'Error', bloqueado: 'Bloqueado',
};

export function PasoEnvio({ envios, estado, resultado, onResultado }: Props) {
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const correos = envios.filter(e => e.canal === 'correo').length;
  const dms = envios.length - correos;

  const lanzar = async () => {
    setEnviando(true); setError('');
    try { onResultado(await api.enviar(envios)); } catch (e) { setError((e as Error).message); }
    finally { setEnviando(false); setConfirmando(false); }
  };

  const marcarEnviado = async (r: ResultadoEnvio) => {
    const b = envios.find(e => e.placeId === r.placeId)!;
    await api.actividad(r.placeId, { tipo: 'enviado', canal: 'instagram', detalle: b.cuerpo });
    setMarcados(new Set(marcados).add(r.placeId));
  };

  if (resultado)
    return (
      <div className="envio">
        <h2>Resultado</h2>
        <ul className="lista">
          {resultado.map(r => {
            const b = envios.find(e => e.placeId === r.placeId);
            return (
              <li key={r.placeId + r.canal}>
                <span className={`chip ${r.estado === 'error' || r.estado === 'bloqueado' ? 'peligro' : r.estado === 'enviado' ? 'ok' : 'aviso'}`}>{ETIQUETA[r.estado] ?? r.estado}</span>
                <b>{b?.destino}</b> <span className="tenue">{r.detalle}</span>
                {r.estado === 'manual' && b && (
                  <span className="acciones">
                    <button className="secundario" onClick={() => navigator.clipboard.writeText(b.cuerpo)}>Copiar mensaje</button>
                    <a className="boton secundario" href={r.url} target="_blank" rel="noreferrer">Abrir perfil</a>
                    <button disabled={marcados.has(r.placeId)} onClick={() => marcarEnviado(r)}>
                      {marcados.has(r.placeId) ? 'Marcado' : 'Marcar como enviado'}
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );

  return (
    <div className="envio">
      <h2>Envío</h2>
      <p>{correos} correos y {dms} mensajes de Instagram listos.</p>
      {!estado?.envioActivo && (
        <div className="caja aviso">
          El envío está <b>desactivado</b> (pendiente de aprobación de marketing). Al pulsar "Enviar" se simula: queda registrado en el
          seguimiento, pero no sale nada.
        </div>
      )}
      {estado?.envioActivo && !estado.smtpConfigurado && <div className="caja error">Falta configurar el correo de GlowPilot (SMTP).</div>}
      <div className="caja">
        Instagram no permite enviar el primer mensaje de forma automática con su API oficial. Para cada DM te dejo el mensaje copiado y el perfil a
        un clic; al enviarlo, márcalo como enviado y queda en el seguimiento.
      </div>
      {error && <div className="caja error">{error}</div>}
      {!confirmando ? (
        <button disabled={!envios.length} onClick={() => setConfirmando(true)}>{estado?.envioActivo ? 'Enviar' : 'Simular envío'} ({envios.length})</button>
      ) : (
        <div className="confirmar">
          <span>{estado?.envioActivo ? `Se van a enviar ${correos} correos reales desde la cuenta de GlowPilot.` : 'Se va a simular el envío.'} ¿Seguro?</span>
          <button disabled={enviando} onClick={lanzar}>{enviando ? 'Enviando…' : 'Sí, enviar'}</button>
          <button className="secundario" onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}
