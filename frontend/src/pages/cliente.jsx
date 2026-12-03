import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get, post } from '../api';
import { dinero, fecha, fechaHora, MODALIDAD, SITUACION, tipoTasaTexto, pct, hoyISO, ahoraISO, diasHasta } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Tip, Dato } from '../ui/ui';
import { ayuda } from '../ayuda';
import { EstadoCuentaVista } from './estados';
import { CompraVista } from './compras';
import { PagoVista } from './pagos';

/** Tienda elegida por el cliente (un vecino puede comprar fiado en varias tiendas). */
function useTienda() {
  const [tiendas, setTiendas] = useState([]);
  const [tienda, setTiendaS] = useState(() => { try { return sessionStorage.getItem('fiame_tienda') || ''; } catch { return ''; } });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    setCargando(true);
    setError('');
    get('/mi/tiendas').then((t) => {
      setTiendas(t);
      const valida = t.some((x) => String(x.id) === String(tienda));
      if (!valida && t[0]) {
        const id = String(t[0].id);
        try { sessionStorage.setItem('fiame_tienda', id); } catch { /* sin almacenamiento */ }
        setTiendaS(id);
      }
    }).catch((e) => setError(e.message)).finally(() => setCargando(false));
  }, []);
  const setTienda = (v) => { try { sessionStorage.setItem('fiame_tienda', v); } catch { /* sin almacenamiento */ } setTiendaS(v); };
  return { tiendas, tienda, setTienda, qs: tienda ? `?tiendaId=${tienda}` : '', cargando, error };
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
  const [error, setError] = useState('');
  useEffect(() => {
    if (!t.tienda) return;
    setError('');
    get(`/mi/resumen${t.qs}&fecha=${hoyISO()}`).then(setR).catch((e) => setError(e.message));
  }, [t.tienda]);

  const limite = Number(r?.resumen?.limite || 0);
  const utilizado = Number(r?.resumen?.utilizado || 0);
  const pctUso = limite > 0 ? Math.min(100, Math.round((utilizado / limite) * 100)) : 0;
  const barClase = r?.resumen?.enMora || pctUso >= 95 ? 'bad' : pctUso >= 75 ? 'warn' : '';
  const ultimoVencido = r?.ultimoEstadoCuenta && r.ultimoEstadoCuenta.estado !== 'PAGADO' && diasHasta(r.ultimoEstadoCuenta.fecha_pago_esperada) < 0;

  return (
    <PantallaCtx.Provider value="miResumen">
      <Encabezado
        titulo={r ? `Hola, ${r.cliente.nombres}` : 'Mi cuenta'}
        sub={r ? <span className="row" style={{ gap: 8 }}><span>Tu crédito en {r.tienda}</span><span className="portal-tag">Portal de consulta · Solo lectura</span></span> : ''}
      >
        <SelectorTienda t={t} />
      </Encabezado>
      <Alerta tipo="bad">{t.error || error}</Alerta>
      {!r && !t.error && !error && <div className="card muted">Cargando tu resumen crediticio…</div>}
      {r && (
        <>
          {r.resumen.situacion === 'EN_MORA' && (
            <Alerta tipo="bad">
              <div className="row" style={{ width: '100%' }}>
                <span><b>Cuenta en mora:</b> tienes deuda vencida que genera interés moratorio diario. Regulariza tu pago en {r.tienda} para volver a comprar al crédito.</span>
                <span className="spacer" />
                <Link className="btn btn-light btn-sm" to="/mi/estados">Ver estados de cuenta</Link>
              </div>
            </Alerta>
          )}
          {r.resumen.situacion === 'BLOQUEADA' && (
            <Alerta tipo="warn">Tu cuenta de crédito se encuentra temporalmente bloqueada por {r.tienda}. Puedes consultar tus saldos y pagar con normalidad.</Alerta>
          )}
          <div className="grid g4">
            <Dato id="limite" label="Línea de crédito" valor={<span className="mono">{dinero(r.resumen.limite, r.cliente.moneda)}</span>} />
            <Dato id="utilizado" label="Utilizado" valor={<span className="mono">{dinero(r.resumen.utilizado, r.cliente.moneda)}</span>} />
            <Dato id="disponible" label="Disponible" valor={<span className="mono">{dinero(r.resumen.disponible, r.cliente.moneda)}</span>} />
            <div className="kpi"><div className="k">Situación <Tip texto={ayuda('miResumen', 'situacion')} /></div><div className="v" style={{ fontSize: 20 }}><Badge tipo={SITUACION[r.resumen.situacion][1]}>{SITUACION[r.resumen.situacion][0]}</Badge></div></div>
          </div>
          <div className="card mt" style={{ padding: '14px 18px' }}>
            <div className="row" style={{ fontSize: 12.5 }}>
              <span><b>Uso de tu línea de crédito:</b> <span className="mono">{pctUso} %</span></span>
              <span className="spacer" />
              <span className="muted mono">{dinero(r.resumen.utilizado, r.cliente.moneda)} de {dinero(r.resumen.limite, r.cliente.moneda)}</span>
            </div>
            <div className="bar-wrap" aria-label={`Uso de línea de crédito ${pctUso} por ciento`}>
              <div className={`bar-fill ${barClase}`} style={{ width: `${pctUso}%` }} />
            </div>
          </div>
          <div className="grid g3 mt">
            <div className="kpi">
              <div className="k">Último estado de cuenta <Tip texto={ayuda('miResumen', 'proximoPago')} /></div>
              {r.ultimoEstadoCuenta ? (<>
                <div className="v mono" style={{ fontSize: 28, color: ultimoVencido ? 'var(--bad)' : undefined }}>{dinero(r.ultimoEstadoCuenta.total_exigible, r.cliente.moneda)}</div>
                <div className="s">
                  Pagar hasta el {fecha(r.ultimoEstadoCuenta.fecha_pago_esperada)} ·{' '}
                  <Badge tipo={r.ultimoEstadoCuenta.estado === 'PAGADO' ? 'b-ok' : ultimoVencido ? 'b-bad' : 'b-warn'}>
                    {r.ultimoEstadoCuenta.estado === 'PAGADO' ? 'Pagado' : ultimoVencido ? `Vencido (${Math.abs(diasHasta(r.ultimoEstadoCuenta.fecha_pago_esperada))} d)` : 'Pendiente'}
                  </Badge>
                </div>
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
              <div className="mt"><Link className="btn btn-light btn-sm" to="/mi/simular">Simular compra →</Link></div>
            </div>
          </div>
          <div className="card mt">
            <div className="row" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>¿Cómo funciona tu crédito en {r.tienda}?</h3>
              <span className="spacer" />
              {r.tiendaInfo?.direccion && (
                <span className="muted" style={{ fontSize: 12 }}>
                  {r.tiendaInfo.direccion}{r.tiendaInfo.telefono ? ` · Tel. ${r.tiendaInfo.telefono}` : ''}
                </span>
              )}
            </div>
            <div className="steps-bar">
              <div className="step-item">
                <span className="step-num">1</span>
                <div><b>Compra en la tienda</b><div className="help-text">Acércate a {r.tienda}. El comerciante registra tu compra fiada con tu tasa pactada vigente.</div></div>
              </div>
              <div className="step-item">
                <span className="step-num">2</span>
                <div><b>Revisa tu estado de cuenta</b><div className="help-text">Cada día {r.cliente.dia_corte} se genera tu liquidación para que verifiques compras e intereses antes del día {r.cliente.dia_pago}.</div></div>
              </div>
              <div className="step-item">
                <span className="step-num">3</span>
                <div><b>Paga en {r.tienda}</b><div className="help-text">Realiza el pago total en la tienda (efectivo, Yape, Plin o transferencia) y consulta tu comprobante aquí.</div></div>
              </div>
            </div>
            <div className="row mt" style={{ paddingTop: 10, borderTop: '1px solid #edf1f6' }}>
              <span className="muted" style={{ fontSize: 12.5 }}>¿Quieres calcular cuánto pagarías antes de ir a la tienda?</span>
              <span className="spacer" />
              <Link className="btn btn-primary btn-sm" to="/mi/simular">Abrir simulador referencial →</Link>
            </div>
          </div>
        </>
      )}
    </PantallaCtx.Provider>
  );
}

/** K2. Mis estados de cuenta. */
export function MisEstados() {
  const t = useTienda();
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const nav = useNavigate();
  useEffect(() => {
    if (!t.tienda) return;
    setCargando(true);
    get(`/mi/estados-cuenta${t.qs}`).then(setLista).catch(() => setLista([])).finally(() => setCargando(false));
  }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="misEstados">
      <Encabezado titulo="Mis estados de cuenta" sub="Listados de pago de cada ciclo."><SelectorTienda t={t} /></Encabezado>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table><thead><tr><th>Corte</th><th>Pagar hasta</th><th className="num">Compras</th><th className="num">Intereses</th><th className="num"><span className="thw">Total <Tip texto={ayuda('misEstados', 'total')} abajo /></span></th><th><span className="thw">Estado <Tip texto={ayuda('misEstados', 'estado')} abajo /></span></th></tr></thead>
            <tbody>
              {lista.map((e) => <tr key={e.id} className="clic" onClick={() => nav(`/mi/estados/${e.id}`)}><td>{fecha(e.fecha_corte)}</td><td>{fecha(e.fecha_pago_esperada)}</td><td className="num mono">{dinero(e.total_capital, e.moneda)}</td><td className="num mono">{dinero(e.total_interes, e.moneda)}</td><td className="num mono"><b>{dinero(e.total_exigible, e.moneda)}</b></td><td><Badge tipo={e.estado === 'PAGADO' ? 'b-ok' : 'b-warn'}>{e.estado === 'PAGADO' ? 'Pagado' : 'Pendiente'}</Badge></td></tr>)}
              {!cargando && lista.length === 0 && <tr><td colSpan={6} className="muted">Aún no tienes estados de cuenta emitidos en esta tienda.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}

export function MiEstado() {
  const { id } = useParams();
  const t = useTienda();
  const [ec, setEc] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!t.tienda) return;
    setError('');
    get(`/mi/estados-cuenta/${id}${t.qs}`).then(setEc).catch((e) => setError(e.message));
  }, [id, t.tienda]);
  if (error) return <Alerta tipo="bad">{error}</Alerta>;
  if (!ec) return <div className="card muted">Cargando estado de cuenta…</div>;
  return (
    <PantallaCtx.Provider value="estadoCuenta">
      <Encabezado titulo="Mi estado de cuenta" sub={`Corte al ${fecha(ec.fecha_corte)} · solo lectura`}>
        <Link className="btn btn-light" to="/mi/estados">← Volver</Link>
        <button className="btn-light" onClick={() => window.print()}>Descargar PDF</button>
      </Encabezado>
      <EstadoCuentaVista ec={ec} />
    </PantallaCtx.Provider>
  );
}

/** K3. Mis compras. */
export function MisCompras() {
  const t = useTienda();
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const nav = useNavigate();
  useEffect(() => {
    if (!t.tienda) return;
    setCargando(true);
    get(`/mi/compras${t.qs}`).then(setLista).catch(() => setLista([])).finally(() => setCargando(false));
  }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="misCompras">
      <Encabezado titulo="Mis compras" sub="Compras fiadas registradas por tu tienda con su plan de pagos."><SelectorTienda t={t} /></Encabezado>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table><thead><tr><th>Fecha</th><th>Productos</th><th><span className="thw">Modalidad <Tip texto={ayuda('misCompras', 'modalidad')} abajo /></span></th><th className="num">Monto</th><th><span className="thw">Estado <Tip texto={ayuda('misCompras', 'estado')} abajo /></span></th></tr></thead>
            <tbody>
              {lista.map((c) => <tr key={c.id} className="clic" onClick={() => nav(`/mi/compras/${c.id}`)}><td>{fechaHora(c.fecha_hora)}</td><td className="muted" style={{ fontSize: 12 }}>{c.productos}</td><td>{MODALIDAD[c.modalidad]}{c.modalidad === 'CUOTAS' ? ` (${c.cuotas_pagadas}/${c.n_cuotas})` : ''}</td><td className="num mono"><b>{dinero(c.monto_financiado, c.moneda)}</b></td><td><Badge tipo={c.estado === 'CANCELADA' ? 'b-ok' : 'b-info'}>{c.estado === 'CANCELADA' ? 'Cancelada' : 'Vigente'}</Badge></td></tr>)}
              {!cargando && lista.length === 0 && <tr><td colSpan={5} className="muted">No tienes compras al crédito registradas en esta tienda.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}

export function MiCompra() {
  const { id } = useParams();
  const t = useTienda();
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!t.tienda) return;
    setError('');
    get(`/mi/compras/${id}${t.qs}`).then(setC).catch((e) => setError(e.message));
  }, [id, t.tienda]);
  if (error) return <Alerta tipo="bad">{error}</Alerta>;
  if (!c) return <div className="card muted">Cargando detalle de compra…</div>;
  return (
    <PantallaCtx.Provider value="compra">
      <Encabezado titulo={`Compra del ${fecha(c.fecha_hora)}`} sub="Detalle y cronograma (solo lectura)">
        <Link className="btn btn-light" to="/mi/compras">← Volver</Link>
        <button className="btn-light" onClick={() => window.print()}>Imprimir</button>
      </Encabezado>
      <CompraVista c={c} vistaCliente />
    </PantallaCtx.Provider>
  );
}

/** K4. Mis pagos. */
export function MisPagos() {
  const t = useTienda();
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const nav = useNavigate();
  useEffect(() => {
    if (!t.tienda) return;
    setCargando(true);
    get(`/mi/pagos${t.qs}`).then(setLista).catch(() => setLista([])).finally(() => setCargando(false));
  }, [t.tienda]);
  return (
    <PantallaCtx.Provider value="misPagos">
      <Encabezado titulo="Mis pagos" sub="Pagos realizados y cómo se aplicaron."><SelectorTienda t={t} /></Encabezado>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table><thead><tr><th>Fecha</th><th className="num">Días de atraso</th><th className="num">1.º Mora</th><th className="num">2.º Interés</th><th className="num">3.º Capital</th><th className="num"><span className="thw">Total <Tip texto={ayuda('misPagos', 'desglose')} abajo /></span></th></tr></thead>
            <tbody>
              {lista.map((p) => <tr key={p.id} className="clic" onClick={() => nav(`/mi/pagos/${p.id}`)}><td>{fecha(p.fecha_pago_real)}</td><td className="num mono">{p.dias_mora}</td><td className="num mono">{dinero(p.mora_pagada, p.moneda)}</td><td className="num mono">{dinero(p.interes_pagado, p.moneda)}</td><td className="num mono">{dinero(p.capital_pagado, p.moneda)}</td><td className="num mono"><b>{dinero(p.monto_total_pagado, p.moneda)}</b></td></tr>)}
              {!cargando && lista.length === 0 && <tr><td colSpan={6} className="muted">Aún no tienes pagos registrados en esta tienda.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}

export function MiPago() {
  const { id } = useParams();
  const t = useTienda();
  const [p, setP] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!t.tienda) return;
    setError('');
    get(`/mi/pagos/${id}${t.qs}`).then(setP).catch((e) => setError(e.message));
  }, [id, t.tienda]);
  if (error) return <Alerta tipo="bad">{error}</Alerta>;
  if (!p) return <div className="card muted">Cargando comprobante de pago…</div>;
  return (
    <PantallaCtx.Provider value="misPagos">
      <Encabezado titulo="Comprobante de pago" sub="Solo lectura">
        <Link className="btn btn-light" to="/mi/pagos">← Volver</Link>
        <button className="btn-light" onClick={() => window.print()}>Imprimir</button>
      </Encabezado>
      <PagoVista p={p} />
    </PantallaCtx.Provider>
  );
}

/** K5. Simulador de compra al crédito (solo lectura, no genera deuda). */
export function MiSimulador() {
  const t = useTienda();
  const [r, setR] = useState(null);
  const [productos, setProductos] = useState([]);
  const [modalidad, setModalidad] = useState('CUOTAS');
  const [nCuotas, setNCuotas] = useState(3);
  const [items, setItems] = useState([]);
  const [prodSel, setProdSel] = useState('');
  const [cant, setCant] = useState(1);
  const [sim, setSim] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!t.tienda) return;
    setError('');
    setItems([]);
    setSim(null);
    setProdSel('');
    Promise.all([
      get(`/mi/resumen${t.qs}&fecha=${hoyISO()}`),
      get(`/mi/productos${t.qs}`),
    ]).then(([res, prods]) => {
      setR(res);
      setProductos(prods);
      const maxM = Number(res.cliente.max_meses || 3);
      setNCuotas((prev) => Math.min(Number(prev) || 1, maxM));
    }).catch((e) => setError(e.message));
  }, [t.tienda]);

  const disponibles = productos.filter((p) => (modalidad === 'CUOTAS' ? p.permite_cuotas : p.permite_fin_de_mes));
  const prodMap = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  useEffect(() => {
    setSim(null);
    setError('');
    if (!t.tienda || items.length === 0) return undefined;
    const timer = setTimeout(() => {
      post(`/mi/simular${t.qs}`, {
        modalidad,
        nCuotas: Number(nCuotas),
        fechaHora: ahoraISO(),
        items,
      }).then(setSim).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(timer);
  }, [t.tienda, modalidad, nCuotas, items]);

  const cambiarModalidad = (nueva) => {
    setModalidad(nueva);
    setProdSel('');
    setItems((l) => l.filter((i) => {
      const p = prodMap.get(i.productoId);
      return p && (nueva === 'CUOTAS' ? p.permite_cuotas : p.permite_fin_de_mes);
    }));
  };

  const agregar = () => {
    const pid = Number(prodSel);
    if (!pid || cant < 1) return;
    setItems((l) => (l.some((i) => i.productoId === pid)
      ? l.map((i) => (i.productoId === pid ? { ...i, cantidad: i.cantidad + Number(cant) } : i))
      : [...l, { productoId: pid, cantidad: Number(cant) }]));
    setProdSel('');
    setCant(1);
  };

  const moneda = r?.cliente?.moneda || 'PEN';

  return (
    <PantallaCtx.Provider value="miSimulador">
      <Encabezado
        titulo="Simulador de compra"
        sub={<span className="row" style={{ gap: 8 }}><span>{r ? `Calcula cuotas e intereses referenciales en ${r.tienda}.` : 'Simulación referencial en modo solo lectura.'}</span><span className="portal-tag">Solo lectura · No genera deuda</span></span>}
      >
        <SelectorTienda t={t} />
      </Encabezado>
      <Alerta tipo="info">
        <b>Simulación referencial:</b> este cálculo no registra compras ni compromete tu línea de crédito. Para comprar fiado, solicita el registro directamente en {r?.tienda || 'tu tienda'}.
      </Alerta>
      {r && r.resumen.situacion !== 'AL_DIA' && (
        <Alerta tipo="warn">
          Tu cuenta figura como <b>{SITUACION[r.resumen.situacion][0]}</b>. Puedes usar este simulador de referencia, pero deberás regularizar tu situación en {r.tienda} antes de realizar una compra real.
        </Alerta>
      )}
      {r && (
        <div className="grid g3" style={{ marginBottom: 18 }}>
          <div className="kpi">
            <div className="k">Crédito disponible</div>
            <div className="v mono" style={{ fontSize: 22 }}>{dinero(r.resumen.disponible, moneda)}</div>
            <div className="s">de {dinero(r.resumen.limite, moneda)}</div>
          </div>
          <div className="kpi">
            <div className="k">Tu tasa pactada vigente</div>
            <div className="v" style={{ fontSize: 18 }}>{tipoTasaTexto(r.cliente.tipo_tasa, r.cliente.tasa_interes, r.cliente.cap_dias)}</div>
            <div className="s">TEA {pct(r.resumen.tea, 5)}</div>
          </div>
          <div className="kpi">
            <div className="k">Condiciones de tu cuenta</div>
            <div className="v" style={{ fontSize: 18 }}>Corte día {r.cliente.dia_corte} · Pago día {r.cliente.dia_pago}</div>
            <div className="s">Plazo máximo en cuotas: {r.cliente.max_meses} meses</div>
          </div>
        </div>
      )}

      <div className="card">
        <h2>Elige modalidad y productos</h2>
        <div className="grid g4">
          <Field id="modalidad" label="Modalidad de pago" requerido className="span2" tipLado="der">
            <div className="seg" role="radiogroup">
              {['FIN_DE_MES', 'CUOTAS'].map((m) => (
                <button type="button" key={m} className={modalidad === m ? 'on' : ''} onClick={() => cambiarModalidad(m)}>
                  {MODALIDAD[m]}
                </button>
              ))}
            </div>
          </Field>
          <Field id="nCuotas" label="N.º de cuotas" requerido={modalidad === 'CUOTAS'} tipLado="der">
            <input id="nCuotas" type="number" min={1} max={r?.cliente?.max_meses || 36} disabled={modalidad !== 'CUOTAS'} value={modalidad === 'CUOTAS' ? nCuotas : 1} onChange={(e) => setNCuotas(e.target.value)} />
          </Field>
          <div />
          <Field id="producto" label="Producto del catálogo" className="span2">
            <select id="producto" value={prodSel} onChange={(e) => setProdSel(e.target.value)}>
              <option value="">Seleccione un producto…</option>
              {disponibles.map((p) => (
                <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion} · {dinero(p.precio_credito, moneda)}</option>
              ))}
            </select>
          </Field>
          <Field id="cantidad" label="Cantidad">
            <input id="cantidad" type="number" min={1} value={cant} onChange={(e) => setCant(e.target.value)} />
          </Field>
          <div className="field" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn-light" onClick={agregar}>+ Añadir producto</button>
          </div>
        </div>
        <div className="table-wrap mt">
          <table>
            <thead><tr><th>Producto</th><th className="num">Cant.</th><th className="num">Precio crédito</th><th className="num">Subtotal</th><th /></tr></thead>
            <tbody>
              {items.map((i) => {
                const p = prodMap.get(i.productoId);
                return (
                  <tr key={i.productoId}>
                    <td><b>{p?.descripcion}</b><div className="muted" style={{ fontSize: 12 }}>{p?.marca}</div></td>
                    <td className="num mono">{i.cantidad}</td>
                    <td className="num mono">{dinero(p?.precio_credito, moneda)}</td>
                    <td className="num mono"><b>{dinero(Number(p?.precio_credito) * i.cantidad, moneda)}</b></td>
                    <td className="right"><button type="button" className="btn-ghost btn-sm" onClick={() => setItems((l) => l.filter((x) => x !== i))}>Quitar</button></td>
                  </tr>
                );
              })}
              {items.length === 0 && <tr><td colSpan={5} className="muted">Añade uno o más productos para simular tu compra referencial.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <Alerta tipo="bad">{t.error || error}</Alerta>

      {sim && (
        <div className="card">
          <h2>Resultado referencial de la simulación</h2>
          <div className="grid g4">
            <div className="kpi"><div className="k">Total de la compra</div><div className="v mono">{dinero(sim.monto, sim.moneda)}</div></div>
            <div className="kpi"><div className="k">Ciclo estimado <Tip texto={ayuda('miSimulador', 'ciclo')} /></div><div className="v" style={{ fontSize: 17 }}>Corte {fecha(sim.fechaCorte)}</div><div className="s">Fecha de pago de referencia: {fecha(sim.fechaPagoRef)}</div></div>
            <div className="kpi">
              <div className="k">{modalidad === 'CUOTAS' ? 'Días de gracia total' : 'Días de interés'} <Tip texto={ayuda('miSimulador', 'dias')} /></div>
              <div className="v mono">{modalidad === 'CUOTAS' ? sim.diasGracia : sim.cronograma[0].diasInteres}</div>
              <div className="s">{modalidad === 'CUOTAS' ? `Capital capitalizado: ${dinero(sim.capitalCapitalizado, sim.moneda)}` : `TEA ${pct(sim.tea, 5)}`}</div>
            </div>
            <div className="kpi">
              <div className="k">{modalidad === 'CUOTAS' ? 'Cuota mensual estimada' : 'Total a pagar estimado'}</div>
              <div className="v mono">{dinero(modalidad === 'CUOTAS' ? sim.cronograma[0].cuotaMensual : sim.totalAPagar, sim.moneda)}</div>
              <div className="s">{modalidad === 'CUOTAS' && Number(sim.interesGracia) > 0 ? `Interés total ${dinero(sim.totalInteres, sim.moneda)} (gracia ${dinero(sim.interesGracia, sim.moneda)} + cuotas ${dinero(sim.interesCuotas, sim.moneda)})` : `Interés total ${dinero(sim.totalInteres, sim.moneda)}`}</div>
            </div>
          </div>
          <div className="fin-strip mt">
            <div><span className="k">TCEA anual (7 dec.) <Tip texto={ayuda('miSimulador', 'tcea')} /></span><b className="mono">{sim.tcea}</b></div>
            <div><span className="k">TEA aplicada</span><b className="mono">{sim.tea}</b></div>
            <div><span className="k">TEM / TED</span><b className="mono">{sim.tem} · {sim.ted}</b></div>
            <div><span className="k">TEA moratoria</span><b className="mono">{sim.teaMora}</b></div>
          </div>
          {modalidad === 'CUOTAS' && (
            <div className="table-wrap mt">
              <table>
                <thead><tr><th>N.º</th><th>Vence</th><th className="num">Saldo inicial</th><th className="num">Interés</th><th className="num">Amortización</th><th className="num">Cuota</th><th className="num">Saldo final</th></tr></thead>
                <tbody>
                  {sim.cronograma.map((q) => (
                    <tr key={q.numeroCuota}>
                      <td>{q.numeroCuota}</td>
                      <td>{fecha(q.fechaVencimiento)}</td>
                      <td className="num mono">{q.saldoInicial}</td>
                      <td className="num mono">{q.interes}</td>
                      <td className="num mono">{q.amortizacion}</td>
                      <td className="num mono"><b>{q.cuotaMensual}</b></td>
                      <td className="num mono">{q.saldoFinal}</td>
                    </tr>
                  ))}
                  <tr className="total">
                    <td colSpan={3}>TOTAL CRONOGRAMA</td>
                    <td className="num mono">{dinero(sim.interesCuotas, sim.moneda)}</td>
                    <td className="num mono">{dinero(sim.capitalCapitalizado, sim.moneda)}</td>
                    <td className="num mono">{dinero(sim.totalAPagar, sim.moneda)}</td>
                    <td className="num mono">0.00</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {sim.excedeLimite && (
            <Alerta tipo="warn">
              Esta simulación supera tu crédito disponible actual ({dinero(sim.disponible, sim.moneda)}).
            </Alerta>
          )}
          <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
            Simulación referencial en base 360 días y tasas con 7 decimales. No genera deuda; acércate a {r?.tienda || 'tu tienda'} si deseas concretar la compra.
          </p>
        </div>
      )}
    </PantallaCtx.Provider>
  );
}
