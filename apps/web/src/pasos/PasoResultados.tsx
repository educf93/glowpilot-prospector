import { useState } from 'react';
import type { Resultado } from '@glowpilot/core';
import { COLOR_GRADO } from './PasoZona.tsx';

interface Props {
  resultados: Resultado[];
  seleccion: Set<string>;
  onSeleccion: (s: Set<string>) => void;
}

export function PasoResultados({ resultados, seleccion, onSeleccion }: Props) {
  const [verDescartados, setVerDescartados] = useState(false);
  const califican = resultados.filter(r => r.evaluacion.califica);
  const filas = verDescartados ? resultados : califican;
  const todos = califican.length > 0 && califican.every(r => seleccion.has(r.lugar.placeId));

  const alternar = (id: string) => {
    const s = new Set(seleccion);
    if (s.has(id)) s.delete(id); else s.add(id);
    onSeleccion(s);
  };

  return (
    <div className="resultados">
      <div className="herramientas">
        <label className="fila">
          <input type="checkbox" checked={todos} onChange={() => onSeleccion(todos ? new Set() : new Set(califican.map(r => r.lugar.placeId)))} />
          Seleccionar todos los que califican ({califican.length})
        </label>
        <label className="fila">
          <input type="checkbox" checked={verDescartados} onChange={e => setVerDescartados(e.target.checked)} />
          Ver también los descartados ({resultados.length - califican.length})
        </label>
      </div>
      <div className="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th></th><th>#</th><th>Prioridad</th><th>Grado</th><th>Negocio</th><th>Categoría</th>
              <th>★</th><th>Reseñas</th><th>Teléfono</th><th>Canales</th><th>Por qué</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ lugar: l, evaluacion: e }, i) => (
              <tr key={l.placeId} className={e.califica ? '' : 'descartado'} onClick={() => e.califica && alternar(l.placeId)}>
                <td><input type="checkbox" disabled={!e.califica} checked={seleccion.has(l.placeId)} onChange={() => alternar(l.placeId)} onClick={ev => ev.stopPropagation()} /></td>
                <td>{i + 1}</td>
                <td>{e.califica && <div className="barra-puntos"><div style={{ width: `${e.puntuacion}%` }} /><span>{e.puntuacion}</span></div>}</td>
                <td>{e.grado && <span className="grado" style={{ background: COLOR_GRADO[e.grado] }}>{e.grado}</span>}</td>
                <td className="negocio">
                  <a href={`https://www.google.com/maps/place/?q=place_id:${l.placeId}`} target="_blank" rel="noreferrer" onClick={ev => ev.stopPropagation()}>{l.nombre}</a>
                </td>
                <td>{l.categoria}</td>
                <td>{l.rating ?? '—'}</td>
                <td>{l.resenas ?? '—'}</td>
                <td className="nowrap">{l.telefono ?? 'sin dato'}{e.movil && ' 📱'}</td>
                <td className="nowrap">{[e.movil && 'WhatsApp', l.instagram && 'Instagram', l.correos.length && 'Correo'].filter(Boolean).join(' · ') || 'Fijo'}</td>
                <td className="porque">{e.califica ? e.senales.slice(1).join(', ') : <span className="motivo">{e.motivoDescarte}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!resultados.length && <p className="tenue">Todavía no hay resultados. Vuelve al paso 1 y busca en una zona.</p>}
    </div>
  );
}
