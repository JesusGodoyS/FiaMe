import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { get, post, put } from '../api';
import { dinero, fecha, pct, SITUACION, hoyISO, tipoTasaTexto, MODALIDAD } from '../formato';
import { teaDesde, temDesde } from '../tasas';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Modal, Th, Dato, useForm } from '../ui/ui';

/** C1. Clientes de la tienda. */
export function Clientes() {
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [situacion, setSituacion] = useState(params.get('situacion') || 'TODAS');
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const nav = useNavigate();
  useEffect(() => {
    setCargando(true);
    get(`/clientes?q=${encodeURIComponent(q)}&situacion=${situacion}&fecha=${hoyISO()}`)
      .then(setLista).catch(() => setLista([])).finally(() => setCargando(false));
  }, [q, situacion]);
  return (
    <PantallaCtx.Provider value="clientes">
      <Encabezado titulo="Clientes" sub="Vecinos a los que tu tienda les fía y su situación de crédito.">
        <Link className="btn btn-primary" to="/negocio/clientes/nuevo">+ Nuevo cliente</Link>
      </Encabezado>
      <div className="card">
        <div className="grid g3">
          <Field id="q" label="Buscar" className="span2"><input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="DNI o nombre" /></Field>
          <Field id="situacion" label="Situación" tipLado="lejos-izq">
            <select id="situacion" value={situacion} onChange={(e) => setSituacion(e.target.value)}>
              <option value="TODAS">Todas</option>{Object.entries(SITUACION).map(([k, [t]]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </Field>
        </div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table>
            <thead><tr><th>DNI</th><th>Cliente</th><th>Tasa pactada</th><th>Corte / pago</th><th className="num">Límite</th><Th id="disponible" num>Disponible</Th><Th id="situacion">Situación</Th></tr></thead>
            <tbody>
              {lista.map((c) => {
                const [t, cls] = SITUACION[c.resumen.situacion];
                return (
                  <tr key={c.id} className="clic" onClick={() => nav(`/negocio/clientes/${c.id}`)}>
                    <td className="mono">{c.dni}</td><td><b>{c.apellidos}, {c.nombres}</b><div className="muted" style={{ fontSize: 12 }}>{c.telefono || ''}</div></td>
                    <td>{tipoTasaTexto(c.tipo_tasa, c.tasa_interes, c.cap_dias)}</td><td>Día {c.dia_corte} / día {c.dia_pago}</td>
                    <td className="num mono">{dinero(c.limite_credito, c.moneda)}</td><td className="num mono"><b>{dinero(c.resumen.disponible, c.moneda)}</b></td>
                    <td><Badge tipo={cls}>{t}</Badge></td>
                  </tr>
                );
              })}
              {!cargando && lista.length === 0 && <tr><td colSpan={7} className="muted">No hay clientes con ese criterio.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}

const VACIO = {
  dni: '', nombres: '', apellidos: '', direccion: '', telefono: '', correo: '', consentimientoDatos: false, usuarioCliente: '', passwordCliente: '',
  moneda: 'PEN', limiteCredito: '', maxMeses: 6, tipoTasa: 'NOMINAL', tasaInteres: '', capDias: 30, tipoTasaMora: 'EFECTIVA', tasaMora: '', capDiasMora: 1,
  diaCorte: 20, horaCorte: '23:59', diaPago: 26, estadoCuenta: 'ACTIVA',
};
const desdeApi = (c) => ({
  dni: c.dni, nombres: c.nombres, apellidos: c.apellidos, direccion: c.direccion || '', telefono: c.telefono || '', correo: c.correo || '',
  consentimientoDatos: c.consentimiento_datos, usuarioCliente: c.usuario || '', passwordCliente: '', moneda: c.moneda, limiteCredito: c.limite_credito,
  maxMeses: c.max_meses, tipoTasa: c.tipo_tasa, tasaInteres: String(+(Number(c.tasa_interes) * 100).toFixed(7)), capDias: c.cap_dias || 30,
  tipoTasaMora: c.tipo_tasa_mora, tasaMora: String(+(Number(c.tasa_mora) * 100).toFixed(7)), capDiasMora: c.cap_dias_mora || 1,
  diaCorte: c.dia_corte, horaCorte: c.hora_corte, diaPago: c.dia_pago, estadoCuenta: c.estado_cuenta,
});

/** C2. Ficha crediticia del cliente (alta / edición) y C3 baja. */
export function ClienteFicha() {
  const { id } = useParams();
  const nav = useNavigate();
  const f = useForm(VACIO);
  const [cli, setCli] = useState(null);
  const [historial, setHistorial] = useState({ compras: [], estados: [] });
  const [baja, setBaja] = useState(false);
  const [ok, setOk] = useState('');
  const cargar = () => get(`/clientes/${id}?fecha=${hoyISO()}`).then((c) => { setCli(c); f.setV(desdeApi(c)); });
  useEffect(() => {
    if (!id) return;
    cargar();
    Promise.all([get(`/compras?clienteId=${id}`), get(`/estados-cuenta?clienteId=${id}`)]).then(([compras, estados]) => setHistorial({ compras, estados }));
  }, [id]);
  const v = f.v;
  const tea = teaDesde(v.tipoTasa, v.tasaInteres, v.capDias);
  const teaMora = teaDesde(v.tipoTasaMora, v.tasaMora, v.capDiasMora);
  const enviar = async (e) => {
    e.preventDefault(); f.limpiar(); setOk('');
    try {
      const body = { ...v, capDias: v.tipoTasa === 'NOMINAL' ? v.capDias : null, capDiasMora: v.tipoTasaMora === 'NOMINAL' ? v.capDiasMora : null };
      if (id) { await put(`/clientes/${id}`, body); setOk('Cambios guardados. Las nuevas condiciones solo aplican a compras futuras.'); cargar(); } else { const r = await post('/clientes', body); nav(`/negocio/clientes/${r.id}`); }
    } catch (err) { f.fallo(err); }
  };
  const E = f.errores;
  return (
    <PantallaCtx.Provider value="cliente">
      <Encabezado titulo={id ? `Ficha crediticia · ${cli ? `${cli.nombres} ${cli.apellidos}` : ''}` : 'Nuevo cliente'} sub="Datos generales y condiciones de crédito pactadas.">
        {id && cli?.activo && <Link className="btn btn-primary" to={`/negocio/venta?cliente=${id}`}>+ Venta al crédito</Link>}
        {id && cli?.activo && <button className="btn-danger" type="button" onClick={() => setBaja(true)}>Dar de baja</button>}
        {id && cli && !cli.activo && <button className="btn-light" type="button" onClick={async () => { await post(`/clientes/${id}/reactivar`); cargar(); }}>Reactivar</button>}
      </Encabezado>
      {cli && (
        <div className="grid g4" style={{ marginBottom: 18 }}>
          <Dato id="limiteCredito" label="Límite de crédito" valor={dinero(cli.resumen.limite, cli.moneda)} />
          <Dato id="utilizado" label="Crédito utilizado" valor={dinero(cli.resumen.utilizado, cli.moneda)} />
          <Dato id="disponible" label="Crédito disponible" valor={dinero(cli.resumen.disponible, cli.moneda)} />
          <div className="kpi"><div className="k">Situación</div><div className="v" style={{ fontSize: 20 }}><Badge tipo={SITUACION[cli.resumen.situacion][1]}>{SITUACION[cli.resumen.situacion][0]}</Badge></div></div>
        </div>
      )}
      <Alerta tipo="ok">{ok}</Alerta>
      <form onSubmit={enviar}>
        <div className="card">
          <h2>Datos generales (protegidos por la Ley 29733)</h2>
          <div className="grid g3">
            <Field id="dni" label="DNI" requerido error={E.dni}><input id="dni" inputMode="numeric" maxLength={8} value={v.dni} onChange={f.set('dni')} /></Field>
            <Field id="nombres" label="Nombres" requerido error={E.nombres}><input id="nombres" value={v.nombres} onChange={f.set('nombres')} /></Field>
            <Field id="apellidos" label="Apellidos" requerido error={E.apellidos}><input id="apellidos" value={v.apellidos} onChange={f.set('apellidos')} /></Field>
            <Field id="direccion" label="Dirección" error={E.direccion} className="span2"><input id="direccion" value={v.direccion} onChange={f.set('direccion')} /></Field>
            <Field id="telefono" label="Celular" error={E.telefono}><input id="telefono" inputMode="tel" maxLength={9} value={v.telefono} onChange={f.set('telefono')} /></Field>
            <Field id="correo" label="Correo" error={E.correo}><input id="correo" type="email" value={v.correo} onChange={f.set('correo')} /></Field>
            <Field id="consentimientoDatos" label="Consentimiento de datos" requerido error={E.consentimientoDatos} className="span2">
              <label className="check"><input id="consentimientoDatos" type="checkbox" checked={v.consentimientoDatos} onChange={f.set('consentimientoDatos')} /> El cliente autoriza el tratamiento de sus datos personales para la gestión de su crédito.</label>
            </Field>
          </div>
        </div>
        <div className="card">
          <h2>Acceso del cliente (consulta de solo lectura)</h2>
          <div className="grid g2">
            <Field id="usuarioCliente" label="Usuario del cliente" error={E.usuarioCliente}><input id="usuarioCliente" value={v.usuarioCliente} readOnly={Boolean(cli?.usuario)} onChange={f.set('usuarioCliente')} placeholder="ej. juan.perez" /></Field>
            <Field id="passwordCliente" label={cli?.usuario ? 'Nueva contraseña (opcional)' : 'Contraseña temporal'} error={E.passwordCliente}><input id="passwordCliente" type="password" value={v.passwordCliente} onChange={f.set('passwordCliente')} /></Field>
          </div>
        </div>
        <div className="card">
          <h2>Condiciones de crédito</h2>
          <Alerta tipo="info">Los cambios de tasa o condiciones <b>solo se aplican a compras futuras</b>: cada compra conserva la tasa con la que se registró.</Alerta>
          <div className="grid g4">
            <Field id="moneda" label="Moneda" requerido error={E.moneda}><select id="moneda" value={v.moneda} onChange={f.set('moneda')}><option value="PEN">Soles (PEN)</option><option value="USD">Dólares (USD)</option></select></Field>
            <Field id="limiteCredito" label="Límite máximo de crédito" requerido error={E.limiteCredito}><input id="limiteCredito" inputMode="decimal" value={v.limiteCredito} onChange={f.set('limiteCredito')} placeholder="0.00" /></Field>
            <Field id="maxMeses" label="Máximo de meses" requerido error={E.maxMeses}><input id="maxMeses" type="number" min={1} max={36} value={v.maxMeses} onChange={f.set('maxMeses')} /></Field>
            <Field id="estadoCuenta" label="Estado de la cuenta" error={E.estadoCuenta}><select id="estadoCuenta" value={v.estadoCuenta} onChange={f.set('estadoCuenta')}><option value="ACTIVA">Activa</option><option value="BLOQUEADA">Bloqueada</option></select></Field>

            <Field id="tipoTasa" label="Tipo de tasa compensatoria" requerido error={E.tipoTasa}><select id="tipoTasa" value={v.tipoTasa} onChange={f.set('tipoTasa')}><option value="NOMINAL">Nominal (TNA)</option><option value="EFECTIVA">Efectiva (TEA)</option></select></Field>
            <Field id="tasaInteres" label="Tasa compensatoria anual (%)" requerido error={E.tasaInteres} tipLado="der"><input id="tasaInteres" inputMode="decimal" value={v.tasaInteres} onChange={f.set('tasaInteres')} placeholder="36" /></Field>
            <Field id="capDias" label="Capitalización (días)" requerido={v.tipoTasa === 'NOMINAL'} error={E.capDias}>
              <select id="capDias" value={v.capDias} disabled={v.tipoTasa !== 'NOMINAL'} onChange={f.set('capDias')}>
                {[[1, 'Diaria (1)'], [15, 'Quincenal (15)'], [30, 'Mensual (30)'], [60, 'Bimestral (60)'], [90, 'Trimestral (90)'], [180, 'Semestral (180)'], [360, 'Anual (360)']].map(([d, t]) => <option key={d} value={d}>{t}</option>)}
              </select>
            </Field>
            <Field id="tea" label="TEA equivalente (calculada)"><input id="tea" readOnly value={tea == null ? '' : `${(tea * 100).toFixed(5)} %  ·  TEM ${(temDesde(tea) * 100).toFixed(5)} %`} /></Field>

            <Field id="tipoTasaMora" label="Tipo de tasa moratoria" requerido error={E.tipoTasaMora}><select id="tipoTasaMora" value={v.tipoTasaMora} onChange={f.set('tipoTasaMora')}><option value="NOMINAL">Nominal (TNA)</option><option value="EFECTIVA">Efectiva (TEA)</option></select></Field>
            <Field id="tasaMora" label="Tasa moratoria anual (%)" requerido error={E.tasaMora}><input id="tasaMora" inputMode="decimal" value={v.tasaMora} onChange={f.set('tasaMora')} placeholder="36" /></Field>
            <Field id="capDiasMora" label="Capitalización moratoria (días)" requerido={v.tipoTasaMora === 'NOMINAL'} error={E.capDiasMora}>
              <select id="capDiasMora" value={v.capDiasMora} disabled={v.tipoTasaMora !== 'NOMINAL'} onChange={f.set('capDiasMora')}>
                {[[1, 'Diaria (1)'], [15, 'Quincenal (15)'], [30, 'Mensual (30)'], [60, 'Bimestral (60)'], [90, 'Trimestral (90)'], [180, 'Semestral (180)'], [360, 'Anual (360)']].map(([d, t]) => <option key={d} value={d}>{t}</option>)}
              </select>
            </Field>
            <Field id="teaMora" label="TEA moratoria (calculada)"><input id="teaMora" readOnly value={teaMora == null ? '' : `${(teaMora * 100).toFixed(5)} %`} /></Field>

            <Field id="diaCorte" label="Día de corte" requerido error={E.diaCorte}><input id="diaCorte" type="number" min={1} max={28} value={v.diaCorte} onChange={f.set('diaCorte')} /></Field>
            <Field id="horaCorte" label="Hora de corte" requerido error={E.horaCorte}><input id="horaCorte" type="time" value={v.horaCorte} onChange={f.set('horaCorte')} /></Field>
            <Field id="diaPago" label="Día de pago" requerido error={E.diaPago} tipLado="der"><input id="diaPago" type="number" min={1} max={28} value={v.diaPago} onChange={f.set('diaPago')} /></Field>
          </div>
          {tea != null && tea > 0.16 && (
            <Alerta tipo="warn">Referencia legal (Art. 1243 C.C. / Circular N.° 0008-2021-BCRP): la TEA compensatoria ({(tea * 100).toFixed(2)} %) y la tasa moratoria (tope legal de producción: 15 % del tope compensatorio) deben respetar los límites vigentes del BCRP; el sistema bloquea automáticamente toda tasa que supere el tope parametrizado (113.21 % TEA por defecto para validación académica).</Alerta>
          )}
        </div>
        <Alerta tipo="bad">{f.error}</Alerta>
        <div className="row"><span className="spacer" /><Link className="btn btn-light" to="/negocio/clientes">Volver</Link><button className="btn-primary">{id ? 'Guardar cambios' : 'Registrar cliente'}</button></div>
      </form>
      {id && (
        <div className="grid g2 mt">
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <h3 style={{ padding: '16px 18px 0' }}>Compras</h3>
            <table><thead><tr><th>Fecha</th><th>Modalidad</th><th>Tasa congelada</th><th className="num">Monto</th></tr></thead>
              <tbody>{historial.compras.map((c) => (<tr key={c.id} className="clic" onClick={() => nav(`/negocio/compras/${c.id}`)}><td>{fecha(c.fecha_hora)}</td><td>{MODALIDAD[c.modalidad]}{c.modalidad === 'CUOTAS' ? ` (${c.n_cuotas})` : ''}</td><td>{tipoTasaTexto(c.tipo_tasa, c.tasa_interes, c.cap_dias)}</td><td className="num">{dinero(c.monto_financiado, c.moneda)}</td></tr>))}</tbody>
            </table>
          </div>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <h3 style={{ padding: '16px 18px 0' }}>Estados de cuenta</h3>
            <table><thead><tr><th>Corte</th><th>Pago</th><th className="num">Total</th><th>Estado</th></tr></thead>
              <tbody>{historial.estados.map((e) => (<tr key={e.id} className="clic" onClick={() => nav(`/negocio/estados/${e.id}`)}><td>{fecha(e.fecha_corte)}</td><td>{fecha(e.fecha_pago_esperada)}</td><td className="num">{dinero(e.total_exigible, e.moneda)}</td><td><Badge tipo={e.estado === 'PAGADO' ? 'b-ok' : 'b-warn'}>{e.estado === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge></td></tr>))}</tbody>
            </table>
          </div>
        </div>
      )}
      {baja && <BajaCliente id={id} onClose={() => setBaja(false)} onOk={() => { setBaja(false); cargar(); }} />}
    </PantallaCtx.Provider>
  );
}

/** C3. Baja de cliente. */
function BajaCliente({ id, onClose, onOk }) {
  const f = useForm({ motivo: '' });
  const enviar = async () => { try { await post(`/clientes/${id}/baja`, { motivo: f.v.motivo }); onOk(); } catch (e) { f.fallo(e); } };
  return (
    <Modal titulo="Dar de baja al cliente" onClose={onClose}>
      <div className="grid">
        <Alerta tipo="warn">Solo se puede dar de baja a un cliente sin deuda pendiente.</Alerta>
        <Field id="motivo" label="Motivo" requerido error={f.errores.motivo}><textarea id="motivo" rows={3} value={f.v.motivo} onChange={f.set('motivo')} /></Field>
        <Alerta tipo="bad">{f.error}</Alerta>
        <div className="row"><span className="spacer" /><button className="btn-light" onClick={onClose}>Cancelar</button><button className="btn-danger-solid" onClick={enviar}>Confirmar baja</button></div>
      </div>
    </Modal>
  );
}

export { pct };
