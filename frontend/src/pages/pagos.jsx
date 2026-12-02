import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { get, post } from '../api';
import { dinero, fecha, hoyISO, MODALIDAD } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Th, Tip, useForm } from '../ui/ui';
import { ayuda } from '../ayuda';

const MEDIOS = { EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TRANSFERENCIA: 'Transferencia' };

/** Comprobante de pago con la imputación por prelación. */
export function PagoVista({ p }) {
  const numOp = p.numero_operacion || p.numeroOperacion;
  const mon = p.moneda || 'PEN';
  return (
    <PantallaCtx.Provider value="pago">
      <div className="card">
        <div className="row"><h2 style={{ margin: 0 }}>Comprobante de pago N.º {String(p.id || p.pagoId).padStart(6, '0')}</h2><span className="spacer" /><Badge tipo="b-ok">Pagado</Badge></div>
        <p className="muted">{p.nombres} {p.apellidos} · pagado el {fecha(p.fecha_pago_real || p.fechaPago)}{p.medio_pago || p.medioPago ? ` · ${MEDIOS[p.medio_pago || p.medioPago]}` : ''}{numOp ? ` · Op. ${numOp}` : ''}</p>
        <div className="prel">
          <div><span className="n n1">1.º</span><span>Interés por atraso<br /><b>{dinero(p.mora_pagada ?? p.moraPagada, mon)}</b></span></div>
          <div><span className="n n2">2.º</span><span>Interés del crédito<br /><b>{dinero(p.interes_pagado ?? p.interesPagado, mon)}</b></span></div>
          <div><span className="n n3">3.º</span><span>Monto de las compras<br /><b>{dinero(p.capital_pagado ?? p.capitalPagado, mon)}</b></span></div>
        </div>
        <div className="row mt"><span className="spacer" /><span style={{ fontSize: 15 }}>Total pagado:&nbsp;</span><b style={{ fontSize: 24, color: 'var(--primary)' }}>{dinero(p.monto_total_pagado ?? p.totalAPagar, mon)}</b></div>
      </div>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <h3 className="row" style={{ padding: '16px 18px 0', gap: 6 }}>Imputación por partida <Tip texto={ayuda('pagos', 'desglose')} /></h3>
        <table><thead><tr><th>Compra</th><th>Vencimiento</th><th className="num">Días mora</th><th className="num">1.º Mora</th><th className="num">2.º Interés</th><th className="num">3.º Capital</th></tr></thead>
          <tbody>{(p.detalle || []).map((d) => (
            <tr key={d.id || d.cuotaId}><td>{fecha(d.fecha_hora || d.fechaCompra)} · {MODALIDAD[d.modalidad]}{d.modalidad === 'CUOTAS' ? ` ${d.numero_cuota || d.numeroCuota}/${d.n_cuotas || d.nCuotas}` : ''}</td><td>{fecha(d.fecha_vencimiento || d.fechaVencimiento)}</td>
              <td className="num">{d.dias_mora ?? d.diasMora}</td><td className="num">{d.mora}</td><td className="num">{d.interes}</td><td className="num">{d.capital}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </PantallaCtx.Provider>
  );
}

/** C10. Registrar pago (sin pagos parciales, prelación mora -> interés -> capital). */
export function RegistrarPago() {
  const [params] = useSearchParams();
  const [clientes, setClientes] = useState([]);
  const f = useForm({ cliente: params.get('cliente') || '', fechaPago: hoyISO(), montoRecibido: '', medioPago: 'EFECTIVO', numeroOperacion: '' });
  const [prev, setPrev] = useState(null);
  const [prevError, setPrevError] = useState('');
  const [hecho, setHecho] = useState(null);
  useEffect(() => { get('/clientes').then(setClientes); }, []);
  useEffect(() => {
    setPrev(null); setPrevError('');
    if (!f.v.cliente || !f.v.fechaPago) return;
    post('/pagos/previsualizar', { clienteId: Number(f.v.cliente), fechaPago: f.v.fechaPago }).then(setPrev).catch((e) => setPrevError(e.message));
  }, [f.v.cliente, f.v.fechaPago, hecho]);
  const v = f.v;
  const E = f.errores;
  const confirmar = async () => {
    f.limpiar();
    try {
      const r = await post('/pagos', { clienteId: Number(v.cliente), fechaPago: v.fechaPago, montoRecibido: v.montoRecibido, medioPago: v.medioPago, numeroOperacion: v.numeroOperacion });
      const c = clientes.find((x) => String(x.id) === String(v.cliente));
      setHecho({ ...r, nombres: c?.nombres, apellidos: c?.apellidos });
    } catch (e) { f.fallo(e); }
  };
  const limite = prev?.detalle?.[0]?.fechaVencimiento;
  if (hecho) {
    return (
      <PantallaCtx.Provider value="pago">
        <Encabezado titulo="Pago registrado" sub="El pago se aplicó en el orden de prelación: mora, interés y capital.">
          <button className="btn-light" onClick={() => window.print()}>Imprimir comprobante</button>
          <button className="btn-primary" onClick={() => { setHecho(null); f.setV({ ...v, montoRecibido: '', numeroOperacion: '' }); }}>Registrar otro pago</button>
        </Encabezado>
        <PagoVista p={hecho} />
      </PantallaCtx.Provider>
    );
  }
  return (
    <PantallaCtx.Provider value="pago">
      <Encabezado titulo="Registrar pago" sub="El pago debe ser por el monto exacto: no se permiten pagos parciales." />
      <div className="card">
        <div className="grid g3">
          <Field id="cliente" label="Cliente" requerido className="span2">
            <select id="cliente" value={v.cliente} onChange={f.set('cliente')}><option value="">Seleccione un cliente…</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.dni} · {c.apellidos}, {c.nombres}</option>)}</select>
          </Field>
          <Field id="fechaPago" label="Fecha en que paga" requerido error={E.fechaPago}><input id="fechaPago" type="date" value={v.fechaPago} onChange={f.set('fechaPago')} /></Field>
        </div>
      </div>
      <Alerta tipo="warn">{prevError}</Alerta>
      {prev && (
        <div className="card">
          <div className="grid g3">
            <div className="kpi"><div className="k">Fecha límite <Tip texto={ayuda('pago', 'fechaLimite')} /></div><div className="v" style={{ fontSize: 20, color: 'var(--ink)' }}>{fecha(limite)}</div></div>
            <div className="kpi"><div className="k">Fecha en que paga</div><div className="v" style={{ fontSize: 20, color: 'var(--ink)' }}>{fecha(prev.fechaPago)}</div></div>
            <div className="kpi" style={prev.diasMora > 0 ? { background: 'var(--bad-bg)' } : {}}><div className="k">Atraso <Tip texto={ayuda('pago', 'atraso')} /></div><div className="v" style={{ fontSize: 20, color: prev.diasMora > 0 ? 'var(--bad)' : 'var(--ok)' }}>{prev.diasMora} días</div></div>
          </div>
          <h3 className="row mt" style={{ gap: 6 }}>¿Cómo se aplica este pago?</h3>
          <table>
            <tbody>
              <tr><td><span className="n n1" style={{ display: 'inline-grid', width: 28, height: 28, borderRadius: '50%', placeItems: 'center' }}>1.º</span></td><td><b>Interés por atraso</b> <Tip texto={ayuda('pago', 'mora')} /><div className="muted" style={{ fontSize: 12 }}>{prev.diasMora} días de atraso con la tasa moratoria de cada compra</div></td><td className="num" style={{ color: 'var(--bad)', fontWeight: 700 }}>{dinero(prev.totalMora, prev.moneda)}</td></tr>
              <tr><td><span className="n n2" style={{ display: 'inline-grid', width: 28, height: 28, borderRadius: '50%', placeItems: 'center' }}>2.º</span></td><td><b>Interés del crédito</b> <Tip texto={ayuda('pago', 'interes')} /></td><td className="num"><b>{dinero(prev.totalInteres, prev.moneda)}</b></td></tr>
              <tr><td><span className="n n3" style={{ display: 'inline-grid', width: 28, height: 28, borderRadius: '50%', placeItems: 'center' }}>3.º</span></td><td><b>Monto de las compras</b> <Tip texto={ayuda('pago', 'capital')} /></td><td className="num"><b>{dinero(prev.totalCapital, prev.moneda)}</b></td></tr>
              <tr className="total"><td /><td>Total a pagar <Tip texto={ayuda('pago', 'total')} /></td><td className="num" style={{ fontSize: 20, color: 'var(--primary)' }}>{dinero(prev.totalAPagar, prev.moneda)}</td></tr>
            </tbody>
          </table>
          <details className="mt"><summary className="muted">Ver detalle por partida ({prev.detalle.length})</summary>
            <table className="mt"><thead><tr><th>Compra</th><th>Vence</th><Th id="atraso" num>Días</Th><th className="num">Mora</th><th className="num">Interés</th><th className="num">Capital</th><th className="num">Total</th></tr></thead>
              <tbody>{prev.detalle.map((d) => <tr key={d.cuotaId}><td>{fecha(d.fechaCompra)} · {MODALIDAD[d.modalidad]}{d.modalidad === 'CUOTAS' ? ` ${d.numeroCuota}/${d.nCuotas}` : ''}</td><td>{fecha(d.fechaVencimiento)}</td><td className="num">{d.diasMora}</td><td className="num">{d.mora}</td><td className="num">{d.interes}</td><td className="num">{d.capital}</td><td className="num"><b>{d.total}</b></td></tr>)}</tbody>
            </table>
          </details>
          <div className="grid g3 mt">
            <Field id="montoRecibido" label={`Monto recibido (${prev.moneda === 'USD' ? 'US$' : 'S/'})`} requerido error={E.montoRecibido} tipLado="arriba"><input id="montoRecibido" inputMode="decimal" value={v.montoRecibido} onChange={f.set('montoRecibido')} placeholder={prev.totalAPagar} /></Field>
            <Field id="medioPago" label="Medio de pago"><select id="medioPago" value={v.medioPago} onChange={f.set('medioPago')}>{Object.entries(MEDIOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></Field>
            <Field id="numeroOperacion" label="N.º de operación" error={E.numeroOperacion}><input id="numeroOperacion" value={v.numeroOperacion} onChange={f.set('numeroOperacion')} disabled={v.medioPago === 'EFECTIVO'} /></Field>
          </div>
          <Alerta tipo="bad">{f.error}</Alerta>
          <div className="row mt"><span className="muted">El pago debe ser por el monto exacto: no se permiten pagos parciales.</span><span className="spacer" />
            <button className="btn-light" onClick={() => f.setV({ ...v, montoRecibido: prev.totalAPagar })}>Usar monto exacto</button>
            <button className="btn-primary" onClick={confirmar}>Confirmar pago</button></div>
        </div>
      )}
    </PantallaCtx.Provider>
  );
}

/** Listado de pagos. */
export function Pagos() {
  const [lista, setLista] = useState([]);
  const nav = useNavigate();
  useEffect(() => { get('/pagos').then(setLista); }, []);
  return (
    <PantallaCtx.Provider value="pagos">
      <Encabezado titulo="Pagos registrados" sub="Historial con la imputación por prelación."><Link className="btn btn-primary" to="/negocio/pago">+ Registrar pago</Link></Encabezado>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table><thead><tr><th>Fecha</th><th>Cliente</th><th className="num">Días mora</th><th className="num">1.º Mora</th><th className="num">2.º Interés</th><th className="num">3.º Capital</th><th className="num">Total</th><th>Medio</th></tr></thead>
          <tbody>{lista.map((p) => (
            <tr key={p.id} className="clic" onClick={() => nav(`/negocio/pagos/${p.id}`)}><td>{fecha(p.fecha_pago_real)}</td><td>{p.apellidos}, {p.nombres}</td><td className="num">{p.dias_mora}</td><td className="num">{p.mora_pagada}</td><td className="num">{p.interes_pagado}</td><td className="num">{p.capital_pagado}</td><td className="num"><b>{dinero(p.monto_total_pagado, p.moneda)}</b></td><td>{MEDIOS[p.medio_pago] || '—'}</td></tr>
          ))}</tbody>
        </table>
      </div>
    </PantallaCtx.Provider>
  );
}

export function PagoDetalle() {
  const { id } = useParams();
  const [p, setP] = useState(null);
  useEffect(() => { get(`/pagos/${id}`).then(setP); }, [id]);
  if (!p) return null;
  return (
    <PantallaCtx.Provider value="pagos">
      <Encabezado titulo="Comprobante de pago" sub={`${p.nombres} ${p.apellidos} · DNI ${p.dni}`}><button className="btn-light" onClick={() => window.print()}>Imprimir</button></Encabezado>
      <PagoVista p={p} />
    </PantallaCtx.Provider>
  );
}
