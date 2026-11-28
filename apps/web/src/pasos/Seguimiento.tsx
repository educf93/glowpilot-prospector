import { Fragment, useEffect, useState } from 'react';
import type { Etapa } from '@glowpilot/core';
import { api, type ActividadCrm, type ContactoCrm } from '../api.ts';

const NOMBRE_ETAPA: Record<Etapa, string> = {
  nuevo: 'Nuevo', contactado: 'Contactado', respondio: 'Respondió', llamada: 'Llamada agendada',
  cliente: 'Cliente', descartado: 'Descartado', no_contactar: 'No contactar',
};

export function Seguimiento() {
  const [datos, setDatos] = useState<{ contactos: ContactoCrm[]; sinAsignar: ActividadCrm[]; etapas: Etapa[] }>();
  const [abierto, setAbierto] = useState<string>();
  const [aviso, setAviso] = useState('');
  const cargar = () => api.crm().then(setDatos).catch(e => setAviso((e as Error).message));
  useEffect(() => { cargar(); }, []);

  const revisar = async () => {
    try { const r = await api.revisarBuzon(); setAviso(`Buzón revisado: ${r.revisados} correos, ${r.enlazados} respuestas nuevas.`); cargar(); }
    catch (e) { setAviso((e as Error).message); }
  };

  if (!datos) return <main className="contenido"><p className="tenue">{aviso || 'Cargando…'}</p></main>;
  const porEtapa = datos.etapas.map(e => [e, datos.contactos.filter(c => c.etapa === e).length] as const);

  return (
    <main className="contenido seguimiento">
      <div className="herramientas">
        <div className="embudo">{porEtapa.map(([e, n]) => <span key={e} className="chip">{NOMBRE_ETAPA[e]}: {n}</span>)}</div>
        <button className="secundario" onClick={revisar}>Revisar respuestas del correo</button>
      </div>
      {aviso && <div className="caja">{aviso}</div>}
      <p className="tenue">CRM local mientras se elige uno (HubSpot, Pipedrive…). Las respuestas al correo se enlazan solas si el buzón está configurado.</p>
      <div className="tabla-scroll">
        <table>
          <thead><tr><th>Negocio</th><th>Teléfono</th><th>Etapa</th><th>Última actividad</th><th>Actualizado</th></tr></thead>
          <tbody>
            {datos.contactos.map(c => (
              <Fragment key={c.lugar.placeId}>
                <tr onClick={() => setAbierto(abierto === c.lugar.placeId ? undefined : c.lugar.placeId)}>
                  <td className="negocio">{c.lugar.nombre}</td>
                  <td className="nowrap">{c.lugar.telefono ?? 'sin dato'}</td>
                  <td onClick={e => e.stopPropagation()}>
                    <select value={c.etapa} onChange={e => api.cambiarEtapa(c.lugar.placeId, e.target.value as Etapa).then(cargar)}>
                      {datos.etapas.map(e => <option key={e} value={e}>{NOMBRE_ETAPA[e]}</option>)}
                    </select>
                  </td>
                  <td>{c.actividades[0] ? `${c.actividades[0].tipo} · ${c.actividades[0].canal ?? ''}` : '—'}</td>
                  <td className="nowrap">{new Date(c.actualizado).toLocaleString('es-ES')}</td>
                </tr>
                {abierto === c.lugar.placeId && (
                  <tr className="detalle">
                    <td colSpan={5}>
                      {c.actividades.map((a, i) => (
                        <div key={i} className="actividad">
                          <span className="tenue">{new Date(a.fecha).toLocaleString('es-ES')}</span> <b>{a.tipo}</b> {a.canal}
                          {a.detalle && <pre>{a.detalle}</pre>}
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!datos.contactos.length && <p className="tenue">Aún no hay nadie en seguimiento. Aparecen aquí al enviar (o simular) un mensaje.</p>}
      {datos.sinAsignar.length > 0 && (
        <>
          <h3>Mensajes de Instagram sin asignar</h3>
          {datos.sinAsignar.map((a, i) => <div key={i} className="actividad"><span className="tenue">{a.fecha}</span> <pre>{a.detalle}</pre></div>)}
        </>
      )}
    </main>
  );
}
