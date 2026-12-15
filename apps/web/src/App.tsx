import { useEffect, useState } from 'react';
import type { Borrador, Resultado } from '@glowpilot/core';
import { api, type Estado, type ResultadoEnvio } from './api.ts';
import { PasoZona, busquedaInicial } from './pasos/PasoZona.tsx';
import { PasoResultados } from './pasos/PasoResultados.tsx';
import { PasoMensajes, type Edicion } from './pasos/PasoMensajes.tsx';
import { PasoEnvio } from './pasos/PasoEnvio.tsx';
import { Seguimiento } from './pasos/Seguimiento.tsx';
import { Ajustes } from './pasos/Ajustes.tsx';

const PASOS = ['Zona', 'Resultados', 'Mensajes', 'Envío'];

export function App() {
  const [vista, setVista] = useState<'prospeccion' | 'seguimiento' | 'ajustes'>('prospeccion');
  const [estado, setEstado] = useState<Estado>();
  const [paso, setPaso] = useState(0);
  const [busqueda, setBusqueda] = useState(busquedaInicial);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [ediciones, setEdiciones] = useState<Edicion[]>([]);
  const [envio, setEnvio] = useState<ResultadoEnvio[]>();

  const refrescarEstado = () => api.estado().then(setEstado).catch(() => setEstado(undefined));
  useEffect(() => { refrescarEstado(); }, []);

  const listos: Borrador[] = ediciones.filter(e => e.incluir && e.borrador).map(e => e.borrador!);
  const puedeSeguir = [resultados.length > 0, seleccion.size > 0, listos.length > 0, false][paso];

  const reiniciar = () => { setPaso(0); setResultados([]); setSeleccion(new Set()); setEdiciones([]); setEnvio(undefined); };

  return (
    <div className="app">
      <header className="cabecera">
        <div className="marca">Glow<span>Pilot</span> · Prospector</div>
        <nav>
          <button className={vista === 'prospeccion' ? 'activo' : ''} onClick={() => setVista('prospeccion')}>Prospección</button>
          <button className={vista === 'seguimiento' ? 'activo' : ''} onClick={() => setVista('seguimiento')}>Seguimiento</button>
          <button className={vista === 'ajustes' ? 'activo' : ''} onClick={() => setVista('ajustes')}>Ajustes</button>
        </nav>
        {estado && (
          <div className="estado">
            <button className={estado.desarrollo ? 'secundario' : ''} title="Alternar entre producción (Apify) y desarrollo (locales guardados, sin coste)"
              onClick={() => api.guardarAjustes({ modoApp: estado.desarrollo ? 'produccion' : 'desarrollo' }).then(refrescarEstado)}>
              Modo: {estado.desarrollo ? 'desarrollo' : 'producción'}
            </button>
            <span className={`chip ${estado.modo === 'demo' ? 'aviso' : ''}`}>{estado.modo === 'demo' ? 'Sin token de Apify: no se puede buscar' : 'Apify conectado'}</span>
            <span className={`chip ${estado.envioActivo ? 'peligro' : 'aviso'}`}>{estado.envioActivo ? 'Envío ACTIVO' : 'Envío simulado'}</span>
            <span className="chip">Apify este mes: {estado.gastoMesUsd.toFixed(2)} / {estado.presupuestoMensualUsd} $</span>
          </div>
        )}
        {!estado && <div className="estado"><span className="chip peligro">API no disponible</span></div>}
      </header>

      {vista === 'ajustes' ? <Ajustes onGuardado={refrescarEstado} /> : vista === 'seguimiento' ? <Seguimiento /> : (
        <>
          <ol className="pasos">
            {PASOS.map((p, i) => <li key={p} className={i === paso ? 'actual' : i < paso ? 'hecho' : ''}>{i + 1}. {p}</li>)}
          </ol>
          <main className="contenido">
            {paso === 0 && <PasoZona busqueda={busqueda} onBusqueda={setBusqueda} resultados={resultados} onResultados={r => { setResultados(r); setSeleccion(new Set()); refrescarEstado(); }} />}
            {paso === 1 && <PasoResultados resultados={resultados} seleccion={seleccion} onSeleccion={setSeleccion} />}
            {paso === 2 && <PasoMensajes placeIds={[...seleccion]} ediciones={ediciones} onEdiciones={setEdiciones} />}
            {paso === 3 && <PasoEnvio envios={listos} estado={estado} resultado={envio} onResultado={setEnvio} />}
          </main>
          <footer className="barra">
            <button className="secundario" disabled={paso === 0} onClick={() => setPaso(paso - 1)}>Atrás</button>
            <span className="resumen">
              {paso === 0 && `${resultados.filter(r => r.evaluacion.califica).length} califican de ${resultados.length} encontrados`}
              {paso === 1 && `${seleccion.size} seleccionados`}
              {paso === 2 && `${listos.length} mensajes listos`}
            </span>
            {paso < 3
              ? <button disabled={!puedeSeguir} onClick={() => { if (paso === 1) setEdiciones([]); setPaso(paso + 1); }}>Siguiente</button>
              : <button className="secundario" onClick={reiniciar}>Nueva búsqueda</button>}
          </footer>
        </>
      )}
    </div>
  );
}
