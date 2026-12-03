import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post, put } from '../api';
import { dinero, UNIDADES } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Modal, Th, useForm } from '../ui/ui';

function Miniatura({ url }) {
  return url ? <img className="prod-img" src={url} alt="" /> : <div className="prod-img">sin img</div>;
}

/** C4. Catálogo de productos y servicios. */
export function Catalogo() {
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('ACTIVOS');
  const [modalidad, setModalidad] = useState('TODAS');
  const [lista, setLista] = useState([]);
  const [baja, setBaja] = useState(null);
  const cargar = () => get(`/productos?q=${encodeURIComponent(q)}&estado=${estado}&modalidad=${modalidad}`).then(setLista);
  useEffect(() => { cargar(); }, [q, estado, modalidad]);
  return (
    <PantallaCtx.Provider value="catalogo">
      <Encabezado titulo="Catálogo" sub="Productos y servicios que tu tienda vende al crédito (sin stock ni impuestos).">
        <Link className="btn btn-primary" to="/negocio/catalogo/nuevo">+ Nuevo producto</Link>
      </Encabezado>
      <div className="card">
        <div className="grid g4">
          <Field id="q" label="Buscar" className="span2"><input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código, descripción o marca" /></Field>
          <Field id="modalidad" label="Modalidad"><select id="modalidad" value={modalidad} onChange={(e) => setModalidad(e.target.value)}><option value="TODAS">Todas</option><option value="FIN_DE_MES">Fin de mes</option><option value="CUOTAS">Cuotas</option></select></Field>
          <Field id="estado" label="Estado"><select id="estado" value={estado} onChange={(e) => setEstado(e.target.value)}><option value="ACTIVOS">Activos</option><option value="BAJA">De baja</option><option value="TODOS">Todos</option></select></Field>
        </div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th /><th>Código</th><th>Producto</th><th>Unidad</th><th className="num">P. contado</th><th className="num">P. crédito</th><Th id="modalidad">Modalidad</Th><Th id="estado">Estado</Th><th /></tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id}>
                  <td><Miniatura url={p.imagen_url} /></td><td className="mono">{p.codigo}</td>
                  <td><b>{p.descripcion}</b><div className="muted" style={{ fontSize: 12 }}>{[p.marca, p.proveedor].filter(Boolean).join(' · ')}</div></td>
                  <td>{UNIDADES[p.unidad_medida]}</td><td className="num mono">{dinero(p.precio_contado)}</td><td className="num mono"><b>{dinero(p.precio_credito)}</b></td>
                  <td><div className="chips">{p.permite_fin_de_mes && <span className="chip">Fin de mes</span>}{p.permite_cuotas && <span className="chip on">Cuotas</span>}</div></td>
                  <td>{p.activo ? <Badge tipo="b-ok">Activo</Badge> : <Badge>De baja</Badge>}</td>
                  <td><div className="row" style={{ gap: 6 }}>
                    <Link className="btn btn-light btn-sm" to={`/negocio/catalogo/${p.id}`}>Editar</Link>
                    {p.activo ? <button className="btn-danger btn-sm" onClick={() => setBaja(p)}>Baja</button> : <button className="btn-light btn-sm" onClick={async () => { await post(`/productos/${p.id}/reactivar`); cargar(); }}>Reactivar</button>}
                  </div></td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={9} className="muted">No hay productos con ese criterio.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {baja && (
        <Modal titulo={`Dar de baja: ${baja.descripcion}`} onClose={() => setBaja(null)}>
          <p className="muted">El producto dejará de ofrecerse en nuevas ventas. Las compras anteriores conservan su precio y descripción.</p>
          <div className="row"><span className="spacer" /><button className="btn-light" onClick={() => setBaja(null)}>Cancelar</button><button className="btn-danger-solid" onClick={async () => { await post(`/productos/${baja.id}/baja`, {}); setBaja(null); cargar(); }}>Confirmar baja</button></div>
        </Modal>
      )}
    </PantallaCtx.Provider>
  );
}

/** C5. Alta / edición de producto o servicio. */
export function ProductoForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const f = useForm({ codigo: '', descripcion: '', marca: '', unidadMedida: 'UND', proveedor: '', imagenUrl: '', precioContado: '', precioCredito: '', permiteFinDeMes: true, permiteCuotas: false });
  useEffect(() => {
    if (id) get(`/productos/${id}`).then((p) => f.setV({ codigo: p.codigo, descripcion: p.descripcion, marca: p.marca || '', unidadMedida: p.unidad_medida, proveedor: p.proveedor || '', imagenUrl: p.imagen_url || '', precioContado: p.precio_contado, precioCredito: p.precio_credito, permiteFinDeMes: p.permite_fin_de_mes, permiteCuotas: p.permite_cuotas }));
  }, [id]);
  const v = f.v;
  const E = f.errores;
  const dif = Number(v.precioContado) > 0 && Number(v.precioCredito) > 0 ? ((Number(v.precioCredito) - Number(v.precioContado)) / Number(v.precioContado)) * 100 : null;
  const enviar = async (e) => {
    e.preventDefault(); f.limpiar();
    try { if (id) await put(`/productos/${id}`, v); else await post('/productos', v); nav('/negocio/catalogo'); } catch (err) { f.fallo(err); }
  };
  return (
    <PantallaCtx.Provider value="producto">
      <Encabezado titulo={id ? 'Editar producto' : 'Nuevo producto o servicio'} sub="Identificación completa, precios y modalidades de venta al crédito." />
      <form onSubmit={enviar}>
        <div className="card">
          <h2>Identificación</h2>
          <div className="grid g3">
            <Field id="codigo" label="Código" requerido error={E.codigo}><input id="codigo" value={v.codigo} onChange={f.set('codigo')} /></Field>
            <Field id="descripcion" label="Descripción" requerido error={E.descripcion} className="span2"><input id="descripcion" value={v.descripcion} onChange={f.set('descripcion')} /></Field>
            <Field id="marca" label="Marca" error={E.marca}><input id="marca" value={v.marca} onChange={f.set('marca')} /></Field>
            <Field id="unidadMedida" label="Unidad de medida" requerido error={E.unidadMedida}><select id="unidadMedida" value={v.unidadMedida} onChange={f.set('unidadMedida')}>{Object.entries(UNIDADES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
            <Field id="proveedor" label="Proveedor" error={E.proveedor}><input id="proveedor" value={v.proveedor} onChange={f.set('proveedor')} /></Field>
            <Field id="imagenUrl" label="Imagen (URL)" error={E.imagenUrl} className="span2" tipLado="der"><input id="imagenUrl" value={v.imagenUrl} onChange={f.set('imagenUrl')} placeholder="https://…/producto.jpg" /></Field>
            <div className="field"><span className="lbl">Vista previa</span><Miniatura url={v.imagenUrl} /></div>
          </div>
        </div>
        <div className="card">
          <h2>Precios y modalidades</h2>
          <div className="grid g3">
            <Field id="precioContado" label="Precio contado (S/)" requerido error={E.precioContado}><input id="precioContado" inputMode="decimal" value={v.precioContado} onChange={f.set('precioContado')} placeholder="0.00" /></Field>
            <Field id="precioCredito" label="Precio lista - crédito (S/)" requerido error={E.precioCredito} tipLado="der"><input id="precioCredito" inputMode="decimal" value={v.precioCredito} onChange={f.set('precioCredito')} placeholder="0.00" /></Field>
            <Field id="diferencial" label="Diferencial (calculado)"><input id="diferencial" readOnly value={dif == null ? '' : `${dif.toFixed(2)} %`} /></Field>
            <Field id="permiteFinDeMes" label="Permite fin de mes" error={E.permiteFinDeMes}>
              <label className="check"><input id="permiteFinDeMes" type="checkbox" checked={v.permiteFinDeMes} onChange={f.set('permiteFinDeMes')} /> Se puede vender para pago único en la fecha de pago</label>
            </Field>
            <Field id="permiteCuotas" label="Permite cuotas" error={E.permiteCuotas}>
              <label className="check"><input id="permiteCuotas" type="checkbox" checked={v.permiteCuotas} onChange={f.set('permiteCuotas')} /> Se puede financiar en cuotas mensuales</label>
            </Field>
          </div>
        </div>
        <Alerta tipo="bad">{f.error}</Alerta>
        <div className="row"><span className="spacer" /><Link className="btn btn-light" to="/negocio/catalogo">Cancelar</Link><button className="btn-primary">{id ? 'Guardar cambios' : 'Registrar producto'}</button></div>
      </form>
    </PantallaCtx.Provider>
  );
}
