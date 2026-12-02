import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { get, post } from '../api';
import { dinero, fecha, ahoraISO, hoyISO, SITUACION, tipoTasaTexto, pct, MODALIDAD } from '../formato';
import { Field, PantallaCtx, Encabezado, Alerta, Badge, Tip } from '../ui/ui';
import { ayuda } from '../ayuda';

/** C6. Registrar venta al crédito. */
export default function Venta() {
  const [params] = useSearchParams();
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [clienteId, setClienteId] = useState(params.get('cliente') || '');
  const [fechaHora, setFechaHora] = useState(ahoraISO());
  const [modalidad, setModalidad] = useState('FIN_DE_MES');
  const [nCuotas, setNCuotas] = useState(3);
  const [items, setItems] = useState([]);
  const [prodSel, setProdSel] = useState('');
  const [cant, setCant] = useState(1);
  const [sim, setSim] = useState(null);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState(null);

  useEffect(() => {
    get(`/clientes?fecha=${hoyISO()}`).then((l) => setClientes(l.filter((c) => c.activo)));
    get('/productos?estado=ACTIVOS').then(setProductos);
  }, []);
  // Situación y crédito disponible del cliente a la FECHA DE LA COMPRA (mismo criterio que el servidor).
  // Se vuelve a consultar cada vez que cambia el cliente, la fecha o se registra una venta.
  const [cliente, setCliente] = useState(null);
  const fechaCompra = String(fechaHora).slice(0, 10);
  useEffect(() => {
    setCliente(null);
    if (!clienteId || !/^\d{4}-\d{2}-\d{2}$/.test(fechaCompra)) return;
    get(`/clientes/${clienteId}?fecha=${fechaCompra}`).then(setCliente).catch(() => setCliente(null));
  }, [clienteId, fechaCompra, hecho]);
  const disponibles = productos.filter((p) => (modalidad === 'CUOTAS' ? p.permite_cuotas : p.permite_fin_de_mes));
  const prodMap = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  useEffect(() => {
    setSim(null); setError('');
    if (!clienteId || items.length === 0) return undefined;
    const t = setTimeout(() => {
      post('/ventas/simular', { clienteId: Number(clienteId), fechaHora, modalidad, nCuotas: Number(nCuotas), items })
        .then(setSim).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [clienteId, fechaHora, modalidad, nCuotas, items]);

  const agregar = () => {
    const pid = Number(prodSel);
    if (!pid || cant < 1) return;
    setItems((l) => (l.some((i) => i.productoId === pid) ? l.map((i) => (i.productoId === pid ? { ...i, cantidad: i.cantidad + Number(cant) } : i)) : [...l, { productoId: pid, cantidad: Number(cant) }]));
    setProdSel(''); setCant(1);
  };
  const confirmar = async () => {
    setError('');
    try {
      const r = await post('/ventas', { clienteId: Number(clienteId), fechaHora, modalidad, nCuotas: Number(nCuotas), items });
      setHecho(r); setItems([]); setSim(null);
    } catch (e) { setError(e.message); }
  };
  const bloqueado = cliente && cliente.resumen.situacion !== 'AL_DIA';
  const moneda = cliente?.moneda || 'PEN';

  return (
    <PantallaCtx.Provider value="venta">
      <Encabezado titulo="Registrar venta al crédito" sub="Formulario de compra fiada a fin de mes o en cuotas." />
      {hecho && <Alerta tipo="ok">Venta registrada: {dinero(hecho.monto, hecho.moneda)} · {MODALIDAD[hecho.modalidad]} · pago {fecha(hecho.fechaPagoRef)}. <Link to={`/negocio/compras/${hecho.compraId}`}>Ver cronograma</Link></Alerta>}
      <div className="card">
        <h2>Cliente</h2>
        <div className="grid g3">
          <Field id="cliente" label="Cliente" requerido className="span2">
            <select id="cliente" value={clienteId} onChange={(e) => { setClienteId(e.target.value); setHecho(null); }}>
              <option value="">Seleccione un cliente…</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.dni} · {c.apellidos}, {c.nombres}</option>)}
            </select>
          </Field>
          <Field id="fechaHora" label="Fecha y hora de la compra" requerido><input id="fechaHora" type="datetime-local" value={fechaHora} onChange={(e) => setFechaHora(e.target.value)} /></Field>
        </div>
        {cliente && (
          <div className="grid g4 mt">
            <div className="kpi"><div className="k">Situación <Tip texto={ayuda('venta', 'situacion')} /></div><div className="v" style={{ fontSize: 18 }}><Badge tipo={SITUACION[cliente.resumen.situacion][1]}>{SITUACION[cliente.resumen.situacion][0]}</Badge></div></div>
            <div className="kpi"><div className="k">Crédito disponible <Tip texto={ayuda('venta', 'disponible')} /></div><div className="v" style={{ fontSize: 20 }}>{dinero(cliente.resumen.disponible, cliente.moneda)}</div><div className="s">de {dinero(cliente.limite_credito, cliente.moneda)}</div></div>
            <div className="kpi span2"><div className="k">Tasa pactada que se congela en la compra <Tip texto={ayuda('venta', 'tasa')} /></div><div className="v" style={{ fontSize: 18 }}>{tipoTasaTexto(cliente.tipo_tasa, cliente.tasa_interes, cliente.cap_dias)}</div>
              <div className="s">TEA {pct(cliente.resumen.tea, 5)} · Mora {tipoTasaTexto(cliente.tipo_tasa_mora, cliente.tasa_mora, cliente.cap_dias_mora)} · Corte día {cliente.dia_corte} ({cliente.hora_corte}) · Pago día {cliente.dia_pago} · Máx. {cliente.max_meses} meses</div></div>
          </div>
        )}
        {bloqueado && <Alerta tipo="bad">Este cliente está {SITUACION[cliente.resumen.situacion][0].toLowerCase()}: no se le puede vender al crédito.</Alerta>}
      </div>

      <div className="card">
        <h2>Modalidad y artículos</h2>
        <div className="grid g4">
          <Field id="modalidad" label="Modalidad de pago" requerido className="span2" tipLado="der">
            <div className="seg" role="radiogroup">
              {['FIN_DE_MES', 'CUOTAS'].map((m) => <button type="button" key={m} className={modalidad === m ? 'on' : ''} onClick={() => { setModalidad(m); setItems([]); }}>{MODALIDAD[m]}</button>)}
            </div>
          </Field>
          <Field id="nCuotas" label="N.º de cuotas" requerido={modalidad === 'CUOTAS'} tipLado="der">
            <input id="nCuotas" type="number" min={1} max={cliente?.max_meses || 36} disabled={modalidad !== 'CUOTAS'} value={modalidad === 'CUOTAS' ? nCuotas : 1} onChange={(e) => setNCuotas(e.target.value)} />
          </Field>
          <div />
          <Field id="producto" label="Producto" className="span2">
            <select id="producto" value={prodSel} onChange={(e) => setProdSel(e.target.value)}>
              <option value="">Seleccione un producto…</option>
              {disponibles.map((p) => <option key={p.id} value={p.id}>{p.codigo} · {p.descripcion} · {dinero(p.precio_credito, moneda)}</option>)}
            </select>
          </Field>
          <Field id="cantidad" label="Cantidad"><input id="cantidad" type="number" min={1} value={cant} onChange={(e) => setCant(e.target.value)} /></Field>
          <div className="field" style={{ justifyContent: 'center' }}><button type="button" className="btn-light" onClick={agregar}>+ Añadir producto</button></div>
        </div>
        <table className="mt">
          <thead><tr><th>Producto</th><th className="num">Cant.</th><th className="num"><span className="thw">Precio crédito <Tip texto={ayuda('venta', 'precio')} abajo /></span></th><th className="num"><span className="thw">Subtotal <Tip texto={ayuda('venta', 'subtotal')} abajo /></span></th><th /></tr></thead>
          <tbody>
            {items.map((i) => {
              const p = prodMap.get(i.productoId);
              return (
                <tr key={i.productoId}><td><b>{p?.descripcion}</b><div className="muted" style={{ fontSize: 12 }}>{p?.marca}</div></td><td className="num">{i.cantidad}</td><td className="num">{dinero(p?.precio_credito, moneda)}</td>
                  <td className="num"><b>{dinero(Number(p?.precio_credito) * i.cantidad, moneda)}</b></td><td className="right"><button className="btn-ghost btn-sm" onClick={() => setItems((l) => l.filter((x) => x !== i))}>Quitar</button></td></tr>
              );
            })}
            {items.length === 0 && <tr><td colSpan={5} className="muted">Añada los productos que lleva el cliente.</td></tr>}
          </tbody>
        </table>
      </div>

      {sim && (
        <div className="card">
          <h2 className="row" style={{ gap: 6 }}>Resumen de la compra <Tip texto={ayuda('venta', 'resumen')} /></h2>
          <div className="grid g4">
            <div className="kpi"><div className="k">Total de la compra</div><div className="v">{dinero(sim.monto, sim.moneda)}</div></div>
            <div className="kpi"><div className="k">Ciclo asignado <Tip texto={ayuda('venta', 'ciclo')} /></div><div className="v" style={{ fontSize: 17 }}>Corte {fecha(sim.fechaCorte)}</div><div className="s">Fecha de pago de referencia: {fecha(sim.fechaPagoRef)}</div></div>
            <div className="kpi"><div className="k">{modalidad === 'CUOTAS' ? 'Días de gracia total' : 'Días de interés'} <Tip texto={ayuda('venta', 'dias')} /></div><div className="v">{modalidad === 'CUOTAS' ? sim.diasGracia : sim.cronograma[0].diasInteres}</div>
              <div className="s">{modalidad === 'CUOTAS' ? `Capital capitalizado: ${dinero(sim.capitalCapitalizado, sim.moneda)}` : `TEA ${pct(sim.tea, 5)}`}</div></div>
            <div className="kpi"><div className="k">{modalidad === 'CUOTAS' ? 'Cuota mensual' : 'Total a pagar'}</div><div className="v">{dinero(modalidad === 'CUOTAS' ? sim.cronograma[0].cuotaMensual : sim.totalAPagar, sim.moneda)}</div>
              <div className="s">{modalidad === 'CUOTAS' && Number(sim.interesGracia) > 0 ? `Interés total ${dinero(sim.totalInteres, sim.moneda)} (gracia ${dinero(sim.interesGracia, sim.moneda)} + cuotas ${dinero(sim.interesCuotas, sim.moneda)})` : `Interés total ${dinero(sim.totalInteres, sim.moneda)}`}</div></div>
          </div>
          {modalidad === 'CUOTAS' && (
            <table className="mt"><thead><tr><th>N.º</th><th>Vence</th>{[['saldoInicial', 'Saldo inicial'], ['interes', 'Interés'], ['amortizacion', 'Amortización'], ['cuota', 'Cuota'], ['saldoFinal', 'Saldo final']].map(([k, t]) => <th key={k} className="num"><span className="thw">{t} <Tip texto={ayuda('compra', k)} abajo /></span></th>)}</tr></thead>
              <tbody>{sim.cronograma.map((q) => <tr key={q.numeroCuota}><td>{q.numeroCuota}</td><td>{fecha(q.fechaVencimiento)}</td><td className="num">{q.saldoInicial}</td><td className="num">{q.interes}</td><td className="num">{q.amortizacion}</td><td className="num"><b>{q.cuotaMensual}</b></td><td className="num">{q.saldoFinal}</td></tr>)}</tbody>
            </table>
          )}
          {sim.excedeLimite && (
            <Alerta tipo="bad">
              La compra{modalidad === 'CUOTAS' && Number(sim.interesGracia) > 0 ? ` (capital capitalizado ${dinero(sim.capitalCapitalizado, sim.moneda)})` : ''} excede el crédito disponible ({dinero(sim.disponible, sim.moneda)}).
            </Alerta>
          )}
          <p className="muted" style={{ fontSize: 12 }}>TEA {sim.tea} · TEM {sim.tem} · TED {sim.ted} · TCEA/TIR {sim.tcea} · VAN (COK 15 %) {dinero(sim.van, sim.moneda)} · TEA mora {sim.teaMora} (7 decimales). La tasa queda congelada en la compra.</p>
        </div>
      )}
      <Alerta tipo="bad">{error}</Alerta>
      <div className="row"><span className="spacer" /><button className="btn-primary" disabled={!sim || sim.excedeLimite || bloqueado} onClick={confirmar}>Confirmar y registrar venta al crédito</button></div>
    </PantallaCtx.Provider>
  );
}
