import { useEffect, useState } from 'react';
import { api, type Ajustes as DatosAjustes } from '../api.ts';

type Texto = { clave: string; etiqueta: string; ayuda?: string; tipo?: 'password' | 'number' };

const APIFY: Texto[] = [
  { clave: 'apifyToken', etiqueta: 'Token de Apify', ayuda: 'Hace falta para buscar negocios.', tipo: 'password' },
  { clave: 'presupuesto', etiqueta: 'Presupuesto mensual (USD)', ayuda: 'Si una búsqueda lo supera, no se lanza.', tipo: 'number' },
];
const TWENTY: Texto[] = [
  { clave: 'twentyUrl', etiqueta: 'URL de Twenty', ayuda: 'Ej.: http://localhost:3000' },
  { clave: 'twentyToken', etiqueta: 'Clave de API de Twenty', ayuda: 'Twenty → Ajustes → API y webhooks. Vacía = no se sincroniza.', tipo: 'password' },
];
const SALIDA: Texto[] = [
  { clave: 'smtpHost', etiqueta: 'Servidor (SMTP)' },
  { clave: 'smtpPuerto', etiqueta: 'Puerto', tipo: 'number' },
  { clave: 'smtpUsuario', etiqueta: 'Usuario' },
  { clave: 'smtpClave', etiqueta: 'Contraseña', tipo: 'password' },
  { clave: 'smtpRemitente', etiqueta: 'Remitente', ayuda: 'Ej.: GlowPilot <hola@tudominio.com>' },
];
const BUZON: Texto[] = [
  { clave: 'imapHost', etiqueta: 'Servidor (IMAP)', ayuda: 'Para detectar respuestas. Vacío = no se revisa el buzón.' },
  { clave: 'imapPuerto', etiqueta: 'Puerto', tipo: 'number' },
  { clave: 'imapUsuario', etiqueta: 'Usuario', ayuda: 'Vacío = el mismo que el de salida.' },
  { clave: 'imapClave', etiqueta: 'Contraseña', ayuda: 'Vacío = la misma que la de salida.', tipo: 'password' },
];

export function Ajustes({ onGuardado }: { onGuardado: () => void }) {
  const [datos, setDatos] = useState<DatosAjustes>();
  const [cambios, setCambios] = useState<Record<string, string | null>>({});
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean }>();
  const cargar = () => api.ajustes().then(d => { setDatos(d); setCambios({}); }).catch(e => setAviso({ texto: (e as Error).message, error: true }));
  useEffect(() => { cargar(); }, []);
  if (!datos) return <main className="contenido"><p className="tenue">{aviso?.texto ?? 'Cargando…'}</p></main>;

  const valor = (k: string) => cambios[k] ?? datos.valores[k] ?? '';
  const secretoPuesto = (k: string) => datos.secretosPuestos[k] && cambios[k] === undefined;
  const envioActivo = valor('envioActivo') === 'true';

  const guardar = async () => {
    try {
      await api.guardarAjustes(cambios);
      setAviso({ texto: 'Guardado.' });
      onGuardado();
      cargar();
    } catch (e) { setAviso({ texto: (e as Error).message, error: true }); }
  };

  const campo = (c: Texto) => (
    <label key={c.clave} className="campo">
      <span>{c.etiqueta}</span>
      <input
        type={c.tipo === 'password' ? 'password' : 'text'} inputMode={c.tipo === 'number' ? 'numeric' : undefined}
        autoComplete="off" value={c.tipo === 'password' ? (cambios[c.clave] ?? '') : valor(c.clave)}
        placeholder={secretoPuesto(c.clave) ? '•••••••• (guardada; escribe para cambiarla)' : ''}
        onChange={e => setCambios({ ...cambios, [c.clave]: e.target.value })}
      />
      {c.tipo === 'password' && secretoPuesto(c.clave) && (
        <button type="button" className="secundario" onClick={() => setCambios({ ...cambios, [c.clave]: null })}>Quitar</button>
      )}
      {c.ayuda && <small className="tenue">{c.ayuda}</small>}
    </label>
  );

  return (
    <main className="contenido ajustes">
      <h2>Ajustes</h2>
      <p className="tenue">Se guardan solo en este ordenador. Las contraseñas y el token van cifrados.</p>

      <h3>Búsqueda (Apify)</h3>
      {APIFY.map(campo)}

      <h3>CRM (Twenty)</h3>
      {TWENTY.map(campo)}
      <div className="fila">
        <button type="button" className="secundario" onClick={() => api.probarTwenty().then(() => setAviso({ texto: 'Conexión con Twenty correcta (guarda antes si has cambiado algo).' })).catch(e => setAviso({ texto: (e as Error).message, error: true }))}>Probar conexión</button>
        <button type="button" className="secundario" onClick={() => api.sincronizarTwenty().then(r => setAviso({ texto: `Sincronizados ${r.ok} de ${r.total} contactos.${r.errores.length ? ' ' + r.errores[0] : ''}`, error: r.ok < r.total })).catch(e => setAviso({ texto: (e as Error).message, error: true }))}>Sincronizar contactos existentes</button>
      </div>

      <h3>Correo de salida</h3>
      {SALIDA.map(campo)}

      <h3>Buzón de respuestas</h3>
      {BUZON.map(campo)}

      <h3>Envío</h3>
      <label className="fila">
        <input type="checkbox" checked={envioActivo} onChange={e => setCambios({ ...cambios, envioActivo: String(e.target.checked) })} />
        Envío real activado
      </label>
      <p className={envioActivo ? 'error-texto' : 'tenue'}>
        {envioActivo ? 'Los correos saldrán de verdad.' : 'Desactivado: "Enviar" solo simula y lo apunta en Seguimiento.'}
      </p>

      {aviso && <div className={`caja ${aviso.error ? 'error' : ''}`}>{aviso.texto}</div>}
      <button disabled={!Object.keys(cambios).length} onClick={guardar}>Guardar</button>
    </main>
  );
}
