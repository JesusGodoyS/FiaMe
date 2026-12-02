import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get } from '../api';
import { dinero, fecha, fechaHora, MODALIDAD, SITUACION, tipoTasaTexto, pct, hoyISO } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Tip, Dato } from '../ui/ui';
import { ayuda } from '../ayuda';
import { EstadoCuentaVista } from './estados';
import { CompraVista } from './compras';
import { PagoVista } from './pagos';

/** Tienda elegida por el cliente (un vecino puede comprar fiado en varias tiendas). */
function useTienda() {
  const [tiendas, setTiendas] = useState([]);
  const [tienda, setTiendaS] = useState(() => { try { return sessionStorage.getItem('fiame_tienda') || ''; } catch { return ''; } });
  useEffect(() => { get('/mi/tiendas').then((t) => { setTiendas(t); if (!tienda && t[0]) setTiendaS(String(t[0].id)); }); }, []);
  const setTienda = (v) => { try { sessionStorage.setItem('fiame_tienda', v); } catch { /* sin almacenamiento */ } setTiendaS(v); };
  return { tiendas, tienda, setTienda, qs: tienda ? `?tiendaId=${tienda}` : '' };
}

function SelectorTienda({ t }) {
  if (t.tiendas.length < 2) return null;
  return (
    <PantallaCtx.Provider value="miResumen">
      <div style={{ minWidth: 260 }}>
        <Field id="tienda" label="Tienda" sinTextoBajo tipLado="lejos-izq">
          <select id="tienda" value={t.tienda} onChange={(e) => t.setTienda(e.target.value)}>{t.tiendas.map((x) => <option key={x.id} value={x.id}>{x.nombre_comercial}</option>)}</select>
        </Field>
      </div>
    </PantallaCtx.Provider>
  );
}

/** K1. Mi cuenta (solo lectura). */
export function MiResumen() {
  const t = useTienda();
  const [r, setR] = useState(null);
  useEffect(() => { if (t.tienda) get(`/mi/resumen${t.qs}&fecha=${hoyISO()}`).then(setR); }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="miResumen">
      <Encabezado titulo={r ? `Hola, ${r.cliente.nombres}` : 'Mi cuenta'} sub={r ? `Tu crédito en ${r.tienda} · consulta de solo lectura` : ''}><SelectorTienda t={t} /></Encabezado>
      {r && (
        <>
          <div className="grid g4">
            <Dato id="limite" label="Línea de crédito" valor={dinero(r.resumen.limite, r.cliente.moneda)} />
            <Dato id="utilizado" label="Utilizado" valor={dinero(r.resumen.utilizado, r.cliente.moneda)} />
            <Dato id="disponible" label="Disponible" valor={dinero(r.resumen.disponible, r.cliente.moneda)} />
            <div className="kpi"><div className="k">Situación <Tip texto={ayuda('miResumen', 'situacion')} /></div><div className="v" style={{ fontSize: 20 }}><Badge tipo={SITUACION[r.resumen.situacion][1]}>{SITUACION[r.resumen.situacion][0]}</Badge></div></div>
          </div>
          <div className="grid g3 mt">
            <div className="kpi">
              <div className="k">Último estado de cuenta <Tip texto={ayuda('miResumen', 'proximoPago')} /></div>
              {r.ultimoEstadoCuenta ? (<>
                <div className="v" style={{ fontSize: 28 }}>{dinero(r.ultimoEstadoCuenta.total_exigible, r.cliente.moneda)}</div>
                <div className="s">Pagar hasta el {fecha(r.ultimoEstadoCuenta.fecha_pago_esperada)} · <Badge tipo={r.ultimoEstadoCuenta.estado === 'PAGADO' ? 'b-ok' : 'b-warn'}>{r.ultimoEstadoCuenta.estado === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge></div>
                <div className="mt"><Link className="btn btn-primary btn-sm" to={`/mi/estados/${r.ultimoEstadoCuenta.id}`}>Ver detalle</Link></div>
              </>) : <div className="s mt">Aún no tienes estados de cuenta.</div>}
            </div>
            <div className="kpi">
              <div className="k">Tasa pactada vigente <Tip texto={ayuda('miResumen', 'tasa')} /></div>
              <div className="v" style={{ fontSize: 20 }}>{tipoTasaTexto(r.cliente.tipo_tasa, r.cliente.tasa_interes, r.cliente.cap_dias)}</div>
              <div className="s">Equivale a TEA {pct(r.resumen.tea, 5)}. Mora: {tipoTasaTexto(r.cliente.tipo_tasa_mora, r.cliente.tasa_mora, r.cliente.cap_dias_mora)}.</div>
            </div>
            <div className="kpi">
              <div className="k">Condiciones <Tip texto={ayuda('miResumen', 'condiciones')} /></div>
              <div className="v" style={{ fontSize: 20 }}>Corte día {r.cliente.dia_corte} · Pago día {r.cliente.dia_pago}</div>
              <div className="s">Hora de corte {r.cliente.hora_corte} · hasta {r.cliente.max_meses} meses en cuotas</div>
            </div>
          </div>
          <Alerta tipo="info">Esta es una vista de consulta. Para comprar o pagar acércate a {r.tienda}.</Alerta>
        </>
      )}
    </PantallaCtx.Provider>
  );
}

/** K2. Mis estados de cuenta. */
export function MisEstados() {
  const t = useTienda();
  const [lista, setLista] = useState([]);
  const nav = useNavigate();
  useEffect(() => { if (t.tienda) get(`/mi/estados-cuenta${t.qs}`).then(setLista); }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="estados">
      <Encabezado titulo="Mis estados de cuenta" sub="Listados de pago de cada ciclo."><SelectorTienda t={t} /></Encabezado>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table><thead><tr><th>Corte</th><th>Pagar hasta</th><th className="num">Compras</th><th className="num">Intereses</th><th className="num">Total</th><th>Estado</th></tr></thead>
          <tbody>{lista.map((e) => <tr key={e.id} className="clic" onClick={() => nav(`/mi/estados/${e.id}`)}><td>{fecha(e.fecha_corte)}</td><td>{fecha(e.fecha_pago_esperada)}</td><td className="num">{e.total_capital}</td><td className="num">{e.total_interes}</td><td className="num"><b>{dinero(e.total_exigible, e.moneda)}</b></td><td><Badge tipo={e.estado === 'PAGADO' ? 'b-ok' : 'b-warn'}>{e.estado === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge></td></tr>)}</tbody>
        </table>
      </div>
    </PantallaCtx.Provider>
  );
}

export function MiEstado() {
  const { id } = useParams();
  const t = useTienda();
  const [ec, setEc] = useState(null);
  useEffect(() => { if (t.tienda) get(`/mi/estados-cuenta/${id}${t.qs}`).then(setEc); }, [id, t.tienda]);
  if (!ec) return null;
  return (
    <PantallaCtx.Provider value="estadoCuenta">
      <Encabezado titulo="Mi estado de cuenta" sub={`Corte al ${fecha(ec.fecha_corte)} · solo lectura`}><button className="btn-light" onClick={() => window.print()}>Descargar PDF</button></Encabezado>
      <EstadoCuentaVista ec={ec} />
    </PantallaCtx.Provider>
  );
}

/** K3. Mis compras. */
export function MisCompras() {
  const t = useTienda();
  const [lista, setLista] = useState([]);
  const nav = useNavigate();
  useEffect(() => { if (t.tienda) get(`/mi/compras${t.qs}`).then(setLista); }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="misCompras">
      <Encabezado titulo="Mis compras" sub="Compras fiadas con su plan de pagos."><SelectorTienda t={t} /></Encabezado>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table><thead><tr><th>Fecha</th><th>Productos</th><th><span className="thw">Modalidad <Tip texto={ayuda('misCompras', 'modalidad')} abajo /></span></th><th className="num">Monto</th><th><span className="thw">Estado <Tip texto={ayuda('misCompras', 'estado')} abajo /></span></th></tr></thead>
          <tbody>{lista.map((c) => <tr key={c.id} className="clic" onClick={() => nav(`/mi/compras/${c.id}`)}><td>{fechaHora(c.fecha_hora)}</td><td className="muted" style={{ fontSize: 12 }}>{c.productos}</td><td>{MODALIDAD[c.modalidad]}{c.modalidad === 'CUOTAS' ? ` (${c.cuotas_pagadas}/${c.n_cuotas})` : ''}</td><td className="num"><b>{dinero(c.monto_financiado, c.moneda)}</b></td><td><Badge tipo={c.estado === 'CANCELADA' ? 'b-ok' : 'b-info'}>{c.estado === 'CANCELADA' ? 'Cancelada' : 'Vigente'}</Badge></td></tr>)}</tbody>
        </table>
      </div>
    </PantallaCtx.Provider>
  );
}

export function MiCompra() {
  const { id } = useParams();
  const t = useTienda();
  const [c, setC] = useState(null);
  useEffect(() => { if (t.tienda) get(`/mi/compras/${id}${t.qs}`).then(setC); }, [id, t.tienda]);
  if (!c) return null;
  return (
    <PantallaCtx.Provider value="compra">
      <Encabezado titulo={`Compra del ${fecha(c.fecha_hora)}`} sub="Detalle y cronograma (solo lectura)" />
      <CompraVista c={c} />
    </PantallaCtx.Provider>
  );
}

/** K4. Mis pagos. */
export function MisPagos() {
  const t = useTienda();
  const [lista, setLista] = useState([]);
  const nav = useNavigate();
  useEffect(() => { if (t.tienda) get(`/mi/pagos${t.qs}`).then(setLista); }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="misPagos">
      <Encabezado titulo="Mis pagos" sub="Pagos realizados y cómo se aplicaron."><SelectorTienda t={t} /></Encabezado>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table><thead><tr><th>Fecha</th><th className="num">Días de atraso</th><th className="num">1.º Mora</th><th className="num">2.º Interés</th><th className="num">3.º Capital</th><th className="num"><span className="thw">Total <Tip texto={ayuda('misPagos', 'desglose')} abajo /></span></th></tr></thead>
          <tbody>{lista.map((p) => <tr key={p.id} className="clic" onClick={() => nav(`/mi/pagos/${p.id}`)}><td>{fecha(p.fecha_pago_real)}</td><td className="num">{p.dias_mora}</td><td className="num">{p.mora_pagada}</td><td className="num">{p.interes_pagado}</td><td className="num">{p.capital_pagado}</td><td className="num"><b>{dinero(p.monto_total_pagado, p.moneda)}</b></td></tr>)}</tbody>
        </table>
      </div>
    </PantallaCtx.Provider>
  );
}

export function MiPago() {
  const { id } = useParams();
  const t = useTienda();
  const [p, setP] = useState(null);
  useEffect(() => { if (t.tienda) get(`/mi/pagos/${id}${t.qs}`).then(setP); }, [id, t.tienda]);
  if (!p) return null;
  return (
    <PantallaCtx.Provider value="misPagos">
      <Encabezado titulo="Comprobante de pago" sub="Solo lectura" />
      <PagoVista p={p} />
    </PantallaCtx.Provider>
  );
}
