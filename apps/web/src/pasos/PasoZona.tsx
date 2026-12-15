import { useEffect, useState } from 'react';
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { LatLng } from 'leaflet';
import type { Resultado, Zona } from '@glowpilot/core';
import { api, type Busqueda, type Estimacion } from '../api.ts';

const NICHOS = ['peluquería', 'barbería', 'centro de estética', 'salón de uñas'];
const ALICANTE: [number, number] = [38.3652, -0.4235]; // centro inicial del mapa
export const COLOR_GRADO: Record<string, string> = { A: '#1E7A52', B: '#B26B00', C: '#6B6480' };

export const busquedaInicial: Omit<Busqueda, 'zona'> & { zona?: Zona } = {
  nichos: [...NICHOS], maxPorNicho: 25, revisarInstagram: true, buscarCorreos: false, canales: ['correo', 'instagram'],
};

/** Arrastrar sobre el mapa: donde pulsas es el centro, lo que arrastras es el radio. */
function DibujarCirculo({ activo, onZona }: { activo: boolean; onZona: (z: Zona) => void }) {
  const map = useMap();
  const [centro, setCentro] = useState<LatLng>();
  const [radio, setRadio] = useState(0);
  useEffect(() => {
    if (activo) map.dragging.disable(); else map.dragging.enable();
    map.getContainer().style.cursor = activo ? 'crosshair' : '';
  }, [activo, map]);
  useMapEvents({
    mousedown: e => { if (activo) { setCentro(e.latlng); setRadio(0); } },
    mousemove: e => { if (activo && centro) setRadio(centro.distanceTo(e.latlng)); },
    mouseup: () => {
      if (activo && centro && radio > 50) onZona({ centro: { lat: centro.lat, lng: centro.lng }, radioKm: Math.round(radio / 10) / 100 });
      setCentro(undefined);
    },
  });
  return centro ? <Circle center={centro} radius={radio} pathOptions={{ color: '#A76CFF', dashArray: '6' }} /> : null;
}

interface Props {
  busqueda: typeof busquedaInicial;
  onBusqueda: (b: typeof busquedaInicial) => void;
  resultados: Resultado[];
  onResultados: (r: Resultado[]) => void;
}

export function PasoZona({ busqueda, onBusqueda, resultados, onResultados }: Props) {
  const [dibujando, setDibujando] = useState(!busqueda.zona);
  const [estimacion, setEstimacion] = useState<Estimacion>();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const set = (cambios: Partial<typeof busquedaInicial>) => onBusqueda({ ...busqueda, ...cambios });

  useEffect(() => {
    if (!busqueda.zona || !busqueda.nichos.length) return setEstimacion(undefined);
    api.estimar(busqueda as Busqueda).then(setEstimacion).catch(() => setEstimacion(undefined));
  }, [busqueda]);

  const lanzar = async () => {
    setCargando(true); setError('');
    try { onResultados((await api.buscar(busqueda as Busqueda)).resultados); }
    catch (e) { setError((e as Error).message); }
    finally { setCargando(false); }
  };

  return (
    <div className="zona">
      <div className="mapa">
        <MapContainer center={ALICANTE} zoom={14} style={{ height: '100%' }}>
          <TileLayer attribution='&copy; OpenStreetMap' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <DibujarCirculo activo={dibujando} onZona={z => { set({ zona: z }); setDibujando(false); }} />
          {busqueda.zona && !dibujando && (
            <Circle center={[busqueda.zona.centro.lat, busqueda.zona.centro.lng]} radius={busqueda.zona.radioKm * 1000} pathOptions={{ color: '#6E4A91' }} />
          )}
          {resultados.map(({ lugar: l, evaluacion: e }) => (
            <CircleMarker key={l.placeId} center={[l.lat, l.lng]} radius={e.califica ? 7 : 4}
              pathOptions={{ color: e.califica ? COLOR_GRADO[e.grado!] : '#999', fillOpacity: e.califica ? 0.85 : 0.3 }}>
              <Tooltip>{l.nombre} · {e.califica ? `${e.grado} · ${e.puntuacion}` : e.motivoDescarte}</Tooltip>
            </CircleMarker>
          ))}
        </MapContainer>
        <div className="ayuda-mapa">
          {dibujando ? 'Pulsa en el centro de la zona y arrastra para marcar el radio.' : (
            <button className="secundario" onClick={() => setDibujando(true)}>Dibujar otra zona</button>
          )}
        </div>
      </div>

      <aside className="panel">
        <h2>Zona de búsqueda</h2>
        <p className="tenue">{busqueda.zona ? `Radio de ${busqueda.zona.radioKm} km` : 'Dibuja un círculo en el mapa.'}</p>

        <h3>Nichos</h3>
        {NICHOS.map(n => (
          <label key={n} className="fila">
            <input type="checkbox" checked={busqueda.nichos.includes(n)}
              onChange={e => set({ nichos: e.target.checked ? [...busqueda.nichos, n] : busqueda.nichos.filter(x => x !== n) })} />
            {n}
          </label>
        ))}

        <h3>Redes para contactar</h3>
        {([['correo', 'Correo'], ['instagram', 'Instagram']] as const).map(([c, t]) => (
          <label key={c} className="fila">
            <input type="checkbox" checked={busqueda.canales!.includes(c)}
              onChange={e => set({ canales: e.target.checked ? [...busqueda.canales!, c] : busqueda.canales!.filter(x => x !== c) })} />
            {t}
          </label>
        ))}

        <h3>Opciones</h3>
        <label className="fila">Resultados por nicho
          <input type="number" min={1} max={100} value={busqueda.maxPorNicho} onChange={e => set({ maxPorNicho: Math.max(1, Math.min(100, Number(e.target.value))) })} />
        </label>
        <label className="fila"><input type="checkbox" checked={busqueda.revisarInstagram} onChange={e => set({ revisarInstagram: e.target.checked })} />
          Revisar la bio de Instagram (detecta Booksy, Koibox…)</label>
        <label className="fila"><input type="checkbox" checked={!!busqueda.buscarCorreos} onChange={e => set({ buscarCorreos: e.target.checked })} />
          Buscar correos en sus webs</label>

        {estimacion && (
          <div className="caja">
            {estimacion.modo === 'desarrollo'
              ? <>Modo desarrollo: solo locales ya guardados, sin llamar a Apify (0 $).</>
              : estimacion.modo === 'demo'
              ? <>Falta el token de Apify: ponlo en la pestaña <b>Ajustes</b> para poder buscar.</>
              : <>Hasta {estimacion.lugares} locales. Coste máximo estimado: <b>{estimacion.total.toFixed(2)} $</b> (Maps {estimacion.maps} $ + Instagram {estimacion.instagram} $).</>}
          </div>
        )}
        {error && <div className="caja error">{error}</div>}
        <button disabled={!busqueda.zona || !busqueda.nichos.length || !busqueda.canales!.length || cargando} onClick={lanzar}>
          {cargando ? 'Buscando… (puede tardar unos minutos)' : 'Buscar en esta zona'}
        </button>
      </aside>
    </div>
  );
}
