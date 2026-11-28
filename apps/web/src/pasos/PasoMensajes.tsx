import { useEffect, useState } from 'react';
import { contarPalabras, type Borrador } from '@glowpilot/core';
import { api, type FichaBorradores } from '../api.ts';

export interface Edicion extends FichaBorradores {
  incluir: boolean;
  canalIdx: number;
  /** Copia editable del borrador del canal elegido. */
  borrador?: Borrador;
}

interface Props {
  placeIds: string[];
  ediciones: Edicion[];
  onEdiciones: (e: Edicion[]) => void;
}

const MAX = { correo: 90, instagram: 90 };

export function PasoMensajes({ placeIds, ediciones, onEdiciones }: Props) {
  const [error, setError] = useState('');

  useEffect(() => {
    if (ediciones.length) return;
    api.borradores(placeIds)
      .then(fichas => onEdiciones(fichas.map(f => ({ ...f, incluir: !f.sinAngulo, canalIdx: 0, borrador: f.opciones[0] && { ...f.opciones[0] } }))))
      .catch(e => setError((e as Error).message));
  }, [placeIds, ediciones.length, onEdiciones]);

  const cambiar = (i: number, cambios: Partial<Edicion>) => onEdiciones(ediciones.map((e, j) => (j === i ? { ...e, ...cambios } : e)));
  const cambiarBorrador = (i: number, cambios: Partial<Borrador>) => cambiar(i, { borrador: { ...ediciones[i].borrador!, ...cambios } });

  if (error) return <div className="caja error">{error}</div>;
  if (!ediciones.length) return <p className="tenue">Preparando borradores…</p>;

  return (
    <div className="mensajes">
      <p className="tenue">
        Cada mensaje sale de un dato real del negocio. Puedes editarlo antes de enviarlo. Los que no tienen correo ni Instagram, o de los que no hay
        ningún dato real, se quedan para llamada.
      </p>
      {ediciones.map((e, i) => {
        const b = e.borrador;
        const palabras = b ? contarPalabras(b.cuerpo) : 0;
        return (
          <article key={e.placeId} className={`tarjeta ${e.incluir ? '' : 'apagada'}`}>
            <header>
              <label className="fila">
                <input type="checkbox" checked={e.incluir} disabled={e.sinAngulo} onChange={ev => cambiar(i, { incluir: ev.target.checked })} />
                <b>{e.nombre}</b>
              </label>
              {e.sinAngulo ? (
                <span className="chip aviso">Sin ángulo o sin canal escrito · para llamada: {e.telefono ?? 'sin teléfono'}</span>
              ) : (
                <div className="canales">
                  {e.opciones.map((o, k) => (
                    <button key={o.canal} className={k === e.canalIdx ? '' : 'secundario'}
                      onClick={() => cambiar(i, { canalIdx: k, borrador: { ...o } })}>
                      {o.canal === 'correo' ? 'Correo' : 'Instagram'}
                    </button>
                  ))}
                </div>
              )}
            </header>
            {b && (
              <>
                <div className="tenue">Para: {b.destino} · Ángulo: {b.angulo}</div>
                {b.canal === 'correo' && (
                  <div className="asunto">
                    <input value={b.asunto ?? ''} onChange={ev => cambiarBorrador(i, { asunto: ev.target.value })} aria-label="Asunto" />
                    {b.asuntoAlternativo && (
                      <button className="secundario" title="Cambiar al otro asunto"
                        onClick={() => cambiarBorrador(i, { asunto: b.asuntoAlternativo, asuntoAlternativo: b.asunto })}>⇄ {b.asuntoAlternativo}</button>
                    )}
                  </div>
                )}
                <textarea rows={8} value={b.cuerpo} onChange={ev => cambiarBorrador(i, { cuerpo: ev.target.value })} />
                <div className={`tenue ${palabras > MAX[b.canal] ? 'error-texto' : ''}`}>{palabras} / {MAX[b.canal]} palabras</div>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
