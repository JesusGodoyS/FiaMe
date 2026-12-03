import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post } from '../api';
import { dinero, fecha, hoyISO, MODALIDAD, diasHasta } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Th, Tip, useForm } from '../ui/ui';
import { ayuda } from '../ayuda';

/** Vista del estado de cuenta (listado de pago) para el comerciante y el cliente. */
export function EstadoCuentaVista({ ec, acciones }) {
  const filas = ec.items.map((q) => ({
    key: `q${q.id}`, fecha: q.fecha_hora, concepto: q.modalidad === 'CUOTAS' ? `Cuota ${q.numero_cuota} de ${q.n_cuotas} · ${q.productos}` : q.productos,
    tipo: q.modalidad === 'CUOTAS' ? 'Cuota' : 'Fin de mes', cls: q.modalidad === 'CUOTAS' ? 'b-info' : '',
    dias: q.dias_interes, compra: q.amortizacion, interes: q.interes, total: q.cuota_mensual,
  }));
  for (const v of ec.vencidos) {
    filas.push({ key: `v${v.id}`, fecha: v.fecha_hora, concepto: `Deuda vencida el ${fecha(v.fecha_vencimiento)}`, tipo: 'Vencido', cls: 'b-warn', dias: '', compra: v.amortizacion, interes: v.interes, total: v.pendiente });
    filas.push({ key: `m${v.id}`, fecha: v.fecha_vencimiento, concepto: `Intereses por mora (${v.diasMora} días al ${fecha(ec.fecha_pago_esperada)})`, tipo: 'Mora', cls: 'b-bad', dias: v.diasMora, compra: '', interes: '', total: v.mora });
  }
  const restantes = diasHasta(ec.fecha_pago_esperada);
  // La deuda vencida se separa en capital e interés compensatorio para mostrar la prelación correcta.
  const vencCapital = ec.vencidos.reduce((s, v) => s + Number(v.amortizacion), 0);
  const vencInteres = ec.vencidos.reduce((s, v) => s + Number(v.interes), 0);
  const capitalTotal = Number(ec.total_capital) + vencCapital;
  const interesTotal = Number(ec.total_interes) + vencInteres;
  return (
    <PantallaCtx.Provider value="estadoCuenta">
      <div className="grid g3">
        <div className="hero">
          <div style={{ fontSize: 20, fontWeight: 700 }}>{ec.nombres} {ec.apellidos}</div>
          <div style={{ color: '#cfe3e8', fontSize: 12.5 }}>DNI {ec.dni}</div>
          <div className="mt"><Badge tipo={ec.estado === 'PAGADO' ? 'b-ok' : 'b-bad'}>{ec.estado === 'PAGADO' ? 'Pagado' : 'Pendiente de pago'}</Badge></div>
          <div className="row mt" style={{ gap: 28 }}>
            <div><div style={{ fontSize: 11.5, color: '#cfe3e8' }} className="row">LÍNEA DE CRÉDITO <Tip texto={ayuda('estadoCuenta', 'linea')} /></div><div style={{ fontSize: 20, fontWeight: 800 }}>{dinero(ec.limite_credito, ec.moneda)}</div></div>
            <div><div style={{ fontSize: 11.5, color: '#cfe3e8' }}>CORTE</div><div style={{ fontSize: 20, fontWeight: 800 }}>{fecha(ec.fecha_corte)}</div></div>
          </div>
        </div>
        <div className="kpi">
          <div className="k">Total a pagar <Tip texto={ayuda('estadoCuenta', 'total')} /></div>
          <div className="v mono" style={{ fontSize: 34 }}>{dinero(ec.total_exigible, ec.moneda)}</div>
          <div className="s">El pago debe ser por el monto exacto.</div>
          <div className="grid g2 mt" style={{ gap: '8px 14px', fontSize: 12 }}>
            <div>Compras<br /><b className="mono">{dinero(ec.total_capital, ec.moneda)}</b></div>
            <div>+ Intereses<br /><b className="mono">{dinero(ec.total_interes, ec.moneda)}</b></div>
            <div>+ Vencido (cap. e int.)<br /><b className="mono">{dinero(ec.total_vencido, ec.moneda)}</b></div>
            <div>+ Mora al corte<br /><b className="mono">{dinero(ec.total_mora, ec.moneda)}</b></div>
          </div>
        </div>
        <div className="kpi">
          <div className="k">Fecha de pago <Tip texto={ayuda('estadoCuenta', 'fechaPago')} lado="arriba" /></div>
          <div className="v" style={{ fontSize: 28, color: 'var(--ink)' }}>{fecha(ec.fecha_pago_esperada)}</div>
          <div className="s" style={ec.estado !== 'PAGADO' && restantes < 0 ? { color: 'var(--bad)', fontWeight: 600 } : undefined}>
            {ec.estado === 'PAGADO' ? 'Cancelado' : restantes >= 0 ? (restantes === 1 ? 'Falta 1 día para el vencimiento' : `Faltan ${restantes} días para el vencimiento`) : (restantes === -1 ? 'Vencido hace 1 día' : `Vencido hace ${-restantes} días`)}
          </div>
          <div className="mt">{acciones}</div>
        </div>
      </div>
      {ec.estado !== 'PAGADO' && restantes < 0 && (
        <div className="mt">
          <Alerta tipo="warn">
            Estado de cuenta vencido hace {-restantes} día(s): el total de <b>{dinero(ec.total_exigible, ec.moneda)}</b> corresponde a la liquidación emitida al corte. Al pagar hoy se adicionará interés moratorio diario según la tasa moratoria pactada en cada compra.
          </Alerta>
        </div>
      )}
      <div className="card mt">
        <h3 className="row" style={{ gap: 6 }}>¿Cómo se aplica el pago? (Art. 1257° C.C.) <Tip texto={ayuda('estadoCuenta', 'prelacion')} /></h3>
        <div className="prel">
          <div><span className="n n1">1.º</span><span>Interés por atraso <small className="muted">(moratorio)</small><br /><b className="mono">{dinero(ec.total_mora, ec.moneda)}</b></span></div>
          <div><span className="n n2">2.º</span><span>Interés del crédito <small className="muted">(compensatorio)</small><br /><b className="mono">{dinero(interesTotal, ec.moneda)}</b></span></div>
          <div><span className="n n3">3.º</span><span>Monto de las compras <small className="muted">(capital)</small><br /><b className="mono">{dinero(capitalTotal, ec.moneda)}</b></span></div>
        </div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <h3 style={{ padding: '16px 18px 0' }}>Detalle del ciclo <span className="muted" style={{ fontWeight: 400, fontSize: 12.5 }}>· compras y cuotas que vencen en esta fecha de pago, ordenadas por fecha</span></h3>
        <div className="table-wrap">
          <table>
            <thead><tr><Th id="fecha">Fecha</Th><Th id="concepto">Concepto</Th><Th id="tipo">Tipo</Th><Th id="dias" num>Días</Th><Th id="compra" num>Compra</Th><Th id="interes" num>Interés</Th><Th id="totalFila" num>Total</Th></tr></thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.key}><td>{fecha(f.fecha)}</td><td>{f.concepto}</td><td><Badge tipo={f.cls}>{f.tipo}</Badge></td><td className="num mono">{f.dias === 30 && f.tipo === 'Cuota' ? '30*' : f.dias}</td>
                  <td className="num mono">{f.compra}</td><td className="num mono">{f.interes}</td><td className="num mono"><b>{f.total}</b></td></tr>
              ))}
              <tr className="total"><td colSpan={4}>TOTAL A PAGAR AL {fecha(ec.fecha_pago_esperada)}</td><td className="num mono">{dinero(capitalTotal, ec.moneda)}</td><td className="num mono">{dinero(interesTotal, ec.moneda)}</td><td className="num mono">{dinero(ec.total_exigible, ec.moneda)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="muted" style={{ padding: '10px 18px 14px', margin: 0, fontSize: 12 }}>El interés de las compras a fin de mes se cuenta por los días desde la compra hasta la fecha de pago; el de las cuotas, por el mes comercial de 30 días (*). Si se paga después del {fecha(ec.fecha_pago_esperada)} se agrega el interés por atraso con la tasa moratoria pactada en cada compra.</p>
      </div>
    </PantallaCtx.Provider>
  );
}

/** C9. Estado de cuenta (comerciante). */
export function EstadoCuentaDetalle() {
  const { id } = useParams();
  const [ec, setEc] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { setError(''); get(`/estados-cuenta/${id}`).then(setEc).catch((e) => setError(e.message)); }, [id]);
  if (error) return <Alerta tipo="bad">{error}</Alerta>;
  if (!ec) return <div className="card muted">Cargando estado de cuenta…</div>;
  return (
    <PantallaCtx.Provider value="estadoCuenta">
      <Encabezado titulo="Estado de cuenta" sub={`Ciclo con corte al ${fecha(ec.fecha_corte)} · liquidación con intereses por los días hasta la fecha de pago.`}>
        <Link className="btn btn-light" to="/negocio/estados">← Volver</Link>
        <button className="btn-light" onClick={() => window.print()}>Descargar PDF</button>
        {ec.estado !== 'PAGADO' && <Link className="btn btn-primary" to={`/negocio/pago?cliente=${ec.cliente_id}`}>Registrar pago</Link>}
      </Encabezado>
      <EstadoCuentaVista ec={ec} />
    </PantallaCtx.Provider>
  );
}

/** Listado de estados de cuenta. */
export function EstadosCuenta() {
  const [lista, setLista] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [cliente, setCliente] = useState('');
  const [cargando, setCargando] = useState(true);
  const nav = useNavigate();
  useEffect(() => { get('/clientes').then(setClientes).catch(() => {}); }, []);
  useEffect(() => {
    setCargando(true);
    get(`/estados-cuenta${cliente ? `?clienteId=${cliente}` : ''}`).then(setLista).catch(() => setLista([])).finally(() => setCargando(false));
  }, [cliente]);
  return (
    <PantallaCtx.Provider value="estados">
      <Encabezado titulo="Estados de cuenta" sub="Listados de pago generados en cada fecha de corte." />
      <div className="card"><div className="grid g3">
        <Field id="cliente" label="Cliente"><select id="cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Todos</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.apellidos}, {c.nombres}</option>)}</select></Field>
      </div></div>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table><thead><tr><th>Corte</th><th>Fecha de pago</th><th>Cliente</th><th className="num">Compras</th><th className="num">Intereses</th><th className="num">Vencido + mora</th><Th id="total" num>Total</Th><Th id="estado">Estado</Th></tr></thead>
            <tbody>
              {lista.map((e) => (
                <tr key={e.id} className="clic" onClick={() => nav(`/negocio/estados/${e.id}`)}><td>{fecha(e.fecha_corte)}</td><td>{fecha(e.fecha_pago_esperada)}</td><td>{e.apellidos}, {e.nombres}</td><td className="num mono">{e.total_capital}</td><td className="num mono">{e.total_interes}</td>
                  <td className="num mono">{(Number(e.total_vencido) + Number(e.total_mora)).toFixed(2)}</td><td className="num mono"><b>{dinero(e.total_exigible, e.moneda)}</b></td><td><Badge tipo={e.estado === 'PAGADO' ? 'b-ok' : 'b-warn'}>{e.estado === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge></td></tr>
              ))}
              {!cargando && lista.length === 0 && <tr><td colSpan={8} className="muted">No hay estados de cuenta registrados con ese filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}

/** C8. Corte del ciclo y generación de listados de pago. */
export function Corte() {
  const [clientes, setClientes] = useState([]);
  const f = useForm({ fechaCorte: hoyISO(), alcance: '' });
  const [res, setRes] = useState(null);
  useEffect(() => { get('/clientes').then((l) => setClientes(l.filter((c) => c.activo))); }, []);
  const generar = async () => {
    f.limpiar(); setRes(null);
    try { setRes(await post('/cortes', { fechaCorte: f.v.fechaCorte, clienteId: f.v.alcance || null })); } catch (e) { f.fallo(e); }
  };
  const nombre = (id) => { const c = clientes.find((x) => x.id === id); return c ? `${c.apellidos}, ${c.nombres}` : `Cliente #${id}`; };
  const dia = Number(String(f.v.fechaCorte).slice(8, 10));
  return (
    <PantallaCtx.Provider value="corte">
      <Encabezado titulo="Corte del ciclo" sub="Genera en la fecha de corte el listado de pago de cada cliente." />
      <div className="card">
        <div className="grid g3">
          <Field id="fechaCorte" label="Fecha de corte" requerido error={f.errores.fechaCorte}><input id="fechaCorte" type="date" value={f.v.fechaCorte} onChange={f.set('fechaCorte')} /></Field>
          <Field id="alcance" label="Alcance">
            <select id="alcance" value={f.v.alcance} onChange={f.set('alcance')}>
              <option value="">Todos los clientes con corte el día {dia || '—'}</option>
              {clientes.filter((c) => c.dia_corte === dia).map((c) => <option key={c.id} value={c.id}>{c.apellidos}, {c.nombres}</option>)}
            </select>
          </Field>
          <Field id="generar" label="Generar listados"><button className="btn-primary" onClick={generar}>Generar estados de cuenta</button></Field>
        </div>
        <p className="muted" style={{ fontSize: 12.5 }}>Clientes con corte el día {dia || '—'}: {clientes.filter((c) => c.dia_corte === dia).length}.</p>
      </div>
      <Alerta tipo="bad">{f.error}</Alerta>
      {res && (
        <PantallaCtx.Provider value="corte">
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <h3 className="row" style={{ padding: '16px 18px 0', gap: 6 }}>Resultado del corte al {fecha(res.fechaCorte)} <Tip texto={ayuda('corte', 'resultado')} /></h3>
            <table><thead><tr><th>Cliente</th><th>Fecha de pago</th><th className="num">Total a pagar</th><th>Resultado</th></tr></thead>
              <tbody>
                {res.generados.map((g) => <tr key={g.estadoCuentaId}><td>{nombre(g.clienteId)}</td><td>{fecha(g.fechaPagoEsperada)}</td><td className="num"><b>{dinero(g.totalExigible, g.moneda)}</b></td><td><Link to={`/negocio/estados/${g.estadoCuentaId}`}><Badge tipo="b-ok">Generado · ver</Badge></Link></td></tr>)}
                {res.omitidos.map((o) => <tr key={`o${o.clienteId}`}><td>{nombre(o.clienteId)}</td><td>—</td><td className="num">—</td><td><Badge>{o.motivo}</Badge></td></tr>)}
                {res.generados.length + res.omitidos.length === 0 && <tr><td colSpan={4} className="muted">Ningún cliente tiene corte ese día.</td></tr>}
              </tbody>
            </table>
          </div>
        </PantallaCtx.Provider>
      )}
    </PantallaCtx.Provider>
  );
}

export { MODALIDAD };
