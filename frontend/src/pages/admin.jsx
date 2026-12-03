import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put } from '../api';
import { fecha, fechaHora } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Modal, Th, useForm } from '../ui/ui';

/** A1. Gestión de tiendas (administrador del sistema). */
export function Tiendas() {
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('TODAS');
  const [lista, setLista] = useState([]);
  const [baja, setBaja] = useState(null);
  const [msg, setMsg] = useState('');
  const cargar = () => get(`/admin/tiendas?q=${encodeURIComponent(q)}&estado=${estado}`).then(setLista);
  useEffect(() => { cargar(); }, [q, estado]);
  const reactivar = async (t) => { await post(`/admin/tiendas/${t.id}/reactivar`); setMsg(`Tienda "${t.nombre_comercial}" reactivada.`); cargar(); };
  return (
    <PantallaCtx.Provider value="tiendas">
      <Encabezado titulo="Gestión de tiendas" sub="Alta y baja de los comercios que operan en FiaMe.">
        <Link className="btn btn-primary" to="/admin/tiendas/nueva">+ Nueva tienda</Link>
      </Encabezado>
      <Alerta tipo="ok">{msg}</Alerta>
      <div className="card">
        <div className="grid g3">
          <Field id="q" label="Buscar" className="span2"><input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="RUC, nombre o giro" /></Field>
          <Field id="estado" label="Estado">
            <select id="estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="TODAS">Todas</option><option value="ACTIVAS">Activas</option><option value="BAJA">De baja</option>
            </select>
          </Field>
        </div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>RUC</th><th>Nombre comercial</th><th>Giro</th><th>Administrador</th><th className="num">Clientes</th><th>Alta</th><Th id="estado">Estado</Th><Th id="acciones">Acciones</Th></tr></thead>
            <tbody>
              {lista.map((t) => (
                <tr key={t.id}>
                  <td className="mono">{t.ruc}</td><td><b>{t.nombre_comercial}</b><div className="muted" style={{ fontSize: 12 }}>{t.razon_social}</div></td>
                  <td>{t.giro_negocio}</td><td>{t.usuario_admin}</td><td className="num mono">{t.clientes}</td><td>{fecha(t.fecha_alta)}</td>
                  <td>{t.activo ? <Badge tipo="b-ok">Activa</Badge> : <Badge tipo="b-bad">De baja</Badge>}{!t.activo && t.motivo_baja && <div className="muted" style={{ fontSize: 11.5, maxWidth: 180 }}>{t.motivo_baja}</div>}</td>
                  <td><div className="row" style={{ gap: 6 }}>
                    <Link className="btn btn-light btn-sm" to={`/admin/tiendas/${t.id}`}>Editar</Link>
                    {t.activo ? <button className="btn-danger btn-sm" onClick={() => setBaja(t)}>Dar de baja</button> : <button className="btn-light btn-sm" onClick={() => reactivar(t)}>Reactivar</button>}
                  </div></td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={8} className="muted">No hay tiendas con ese criterio.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {baja && <BajaTienda tienda={baja} onClose={() => setBaja(null)} onOk={() => { setBaja(null); setMsg(`Tienda "${baja.nombre_comercial}" dada de baja.`); cargar(); }} />}
    </PantallaCtx.Provider>
  );
}

/** A3. Confirmación de baja de tienda. */
export function BajaTienda({ tienda, onClose, onOk }) {
  const f = useForm({ motivo: '', confirmar: false });
  const enviar = async () => { try { await post(`/admin/tiendas/${tienda.id}/baja`, { motivo: f.v.motivo }); onOk(); } catch (e) { f.fallo(e); } };
  return (
    <PantallaCtx.Provider value="tienda">
      <Modal titulo={`Dar de baja: ${tienda.nombre_comercial}`} onClose={onClose}>
        <div className="grid">
          <Field id="motivo" label="Motivo de la baja" requerido error={f.errores.motivo}><textarea id="motivo" rows={3} value={f.v.motivo} onChange={f.set('motivo')} /></Field>
          <Field id="confirmar" label="Confirmación" requerido>
            <label className="check"><input type="checkbox" checked={f.v.confirmar} onChange={f.set('confirmar')} /> Entiendo que la tienda no podrá operar hasta que se reactive.</label>
          </Field>
          <Alerta tipo="bad">{f.error}</Alerta>
          <div className="row"><span className="spacer" /><button className="btn-light" onClick={onClose}>Cancelar</button><button className="btn-danger-solid" disabled={!f.v.confirmar} onClick={enviar}>Confirmar baja</button></div>
        </div>
      </Modal>
    </PantallaCtx.Provider>
  );
}

/** A2. Alta / edición de tienda. */
export function TiendaForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const f = useForm({ ruc: '', razonSocial: '', nombreComercial: '', giroNegocio: 'Bodega', direccion: '', telefono: '', correo: '', usuarioAdmin: '', passwordTemporal: '' });
  useEffect(() => {
    if (id) get(`/admin/tiendas/${id}`).then((t) => f.setV({ ruc: t.ruc, razonSocial: t.razon_social, nombreComercial: t.nombre_comercial, giroNegocio: t.giro_negocio, direccion: t.direccion, telefono: t.telefono || '', correo: t.correo || '', usuarioAdmin: t.usuario_admin || '', passwordTemporal: '' }));
  }, [id]);
  const enviar = async (e) => {
    e.preventDefault(); f.limpiar();
    try { if (id) await put(`/admin/tiendas/${id}`, f.v); else await post('/admin/tiendas', f.v); nav('/admin/tiendas'); } catch (err) { f.fallo(err); }
  };
  const giros = ['Bodega', 'Panadería', 'Carnicería', 'Pollería', 'Pescadería', 'Frutería', 'Botica', 'Bazar', 'Licorería', 'Peluquería', 'Spa', 'Minimarket', 'Otro'];
  return (
    <PantallaCtx.Provider value="tienda">
      <Encabezado titulo={id ? 'Editar tienda' : 'Nueva tienda'} sub="Datos del comercio y credenciales de su administrador del negocio." />
      <form onSubmit={enviar}>
        <div className="card">
          <h2>Datos de la tienda</h2>
          <div className="grid g3">
            <Field id="ruc" label="RUC" requerido error={f.errores.ruc} tipLado="der"><input id="ruc" inputMode="numeric" maxLength={11} value={f.v.ruc} onChange={f.set('ruc')} /></Field>
            <Field id="razonSocial" label="Razón social" requerido error={f.errores.razonSocial} className="span2"><input id="razonSocial" value={f.v.razonSocial} onChange={f.set('razonSocial')} /></Field>
            <Field id="nombreComercial" label="Nombre comercial" requerido error={f.errores.nombreComercial}><input id="nombreComercial" value={f.v.nombreComercial} onChange={f.set('nombreComercial')} /></Field>
            <Field id="giroNegocio" label="Giro del negocio" requerido error={f.errores.giroNegocio}>
              <select id="giroNegocio" value={f.v.giroNegocio} onChange={f.set('giroNegocio')}>{giros.map((g) => <option key={g}>{g}</option>)}</select>
            </Field>
            <Field id="telefono" label="Teléfono" error={f.errores.telefono}><input id="telefono" inputMode="tel" value={f.v.telefono} onChange={f.set('telefono')} /></Field>
            <Field id="direccion" label="Dirección" requerido error={f.errores.direccion} className="span2"><input id="direccion" value={f.v.direccion} onChange={f.set('direccion')} /></Field>
            <Field id="correo" label="Correo de la tienda" error={f.errores.correo} tipLado="arriba"><input id="correo" type="email" value={f.v.correo} onChange={f.set('correo')} /></Field>
          </div>
        </div>
        <div className="card">
          <h2>Acceso del administrador del negocio</h2>
          <div className="grid g2">
            <Field id="usuarioAdmin" label="Usuario del administrador del negocio" requerido={!id} error={f.errores.usuarioAdmin}><input id="usuarioAdmin" value={f.v.usuarioAdmin} readOnly={Boolean(id)} onChange={f.set('usuarioAdmin')} /></Field>
            <Field id="passwordTemporal" label={id ? 'Nueva contraseña temporal (opcional)' : 'Contraseña temporal'} requerido={!id} error={f.errores.passwordTemporal}><input id="passwordTemporal" type="password" value={f.v.passwordTemporal} onChange={f.set('passwordTemporal')} /></Field>
          </div>
        </div>
        <Alerta tipo="bad">{f.error}</Alerta>
        <div className="row"><span className="spacer" /><Link className="btn btn-light" to="/admin/tiendas">Cancelar</Link><button className="btn-primary">{id ? 'Guardar cambios' : 'Dar de alta la tienda'}</button></div>
      </form>
    </PantallaCtx.Provider>
  );
}

/** Auditoría de operaciones. */
export function Auditoria({ admin = false }) {
  const [lista, setLista] = useState([]);
  useEffect(() => { get(admin ? '/admin/auditoria' : '/auditoria').then(setLista); }, [admin]);
  return (
    <PantallaCtx.Provider value="auditoria">
      <Encabezado titulo="Auditoría" sub="Todas las operaciones quedan registradas con su usuario, fecha y hora." />
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Fecha y hora</th><th>Usuario</th>{admin && <th>Tienda</th>}<Th id="accion">Acción</Th><th>Entidad</th><th>Detalle</th></tr></thead>
            <tbody>
              {lista.map((a) => (
                <tr key={a.id}><td>{fechaHora(a.fecha)}</td><td>{a.username}</td>{admin && <td>{a.nombre_comercial || '—'}</td>}<td><Badge tipo="b-info">{a.accion}</Badge></td><td>{a.entidad} #{a.entidad_id}</td><td className="muted" style={{ fontSize: 12 }}>{a.detalle ? Object.entries(a.detalle).map(([k, v]) => `${k}: ${v}`).join(' · ') : ''}</td></tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={admin ? 6 : 5} className="muted">No hay eventos de auditoría registrados.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}
