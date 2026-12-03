import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { get } from '../api';
import { dinero, fecha, fechaHora, MODALIDAD, tipoTasaTexto, pct, UNIDADES } from '../formato';
import { PantallaCtx, Encabezado, Badge, Th, Dato, Field, Alerta } from '../ui/ui';

/** Vista de una compra con sus condiciones congeladas y su cronograma (comerciante y cliente). */
export function CompraVista({ c, vistaCliente = false }) {
  const sumInteres = c.cronograma.reduce((s, q) => s + Number(q.interes), 0);
  const sumAmort = c.cronograma.reduce((s, q) => s + Number(q.amortizacion), 0);
  const sumCuota = c.cronograma.reduce((s, q) => s + Number(q.cuota_mensual), 0);
  return (
    <PantallaCtx.Provider value="compra">
      <div className="grid g4" style={{ marginBottom: 18 }}>
        <Dato id="tasa" label="Tasa pactada (congelada)" valor={tipoTasaTexto(c.tipo_tasa, c.tasa_interes, c.cap_dias)} />
        <Dato id="tea" label="TEA aplicada" valor={c.tea_aplicada} />
        <Dato id="tem" label="TEM aplicada" valor={c.tem_aplicada} />
        <Dato id="teaMora" label="TEA moratoria" valor={c.tea_mora_aplicada} />
        {c.tcea_calculada && <Dato id="tcea" label={vistaCliente ? 'TCEA anual' : 'TCEA / TIR anual'} valor={c.tcea_calculada} />}
        {!vistaCliente && c.van_referencial != null && <Dato id="van" label="VAN (COK 15 %)" valor={dinero(c.van_referencial, c.moneda)} />}
        <Dato id="gracia" label={c.modalidad === 'CUOTAS' ? 'Días de gracia total' : 'Fecha de pago'} valor={c.modalidad === 'CUOTAS' ? c.dias_gracia : fecha(c.fecha_pago_ref)} />
        <Dato id="capital" label="Capital (con gracia capitalizada)" valor={dinero(c.capital_capitalizado, c.moneda)} />
        {c.interes_total != null && (
          <div className="kpi">
            <div className="k">Interés total</div>
            <div className="v mono" style={{ fontSize: 20 }}>{dinero(c.interes_total, c.moneda)}</div>
            <div className="s">{c.modalidad === 'CUOTAS' && Number(c.interes_gracia) > 0 ? `Gracia ${dinero(c.interes_gracia, c.moneda)} + cuotas ${dinero(sumInteres, c.moneda)}` : 'Interés compensatorio del ciclo'}</div>
          </div>
        )}
        <div className="kpi"><div className="k">Modalidad</div><div className="v" style={{ fontSize: 18 }}>{MODALIDAD[c.modalidad]}{c.modalidad === 'CUOTAS' ? ` · ${c.n_cuotas} cuotas` : ''}</div><div className="s">Pago de referencia {fecha(c.fecha_pago_ref)}</div></div>
        <div className="kpi"><div className="k">Estado</div><div className="v" style={{ fontSize: 18 }}><Badge tipo={c.estado === 'CANCELADA' ? 'b-ok' : 'b-info'}>{c.estado === 'CANCELADA' ? 'Cancelada' : 'Vigente'}</Badge></div><div className="s">Registrada por {c.registrado_por_usuario}</div></div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <div className="card" style={{ padding: 0 }}>
          <h3 style={{ padding: '16px 18px 0' }}>Productos</h3>
          <div className="table-wrap">
            <table><thead><tr><th>Producto</th><th className="num">Cant.</th><th className="num">Precio crédito</th><th className="num">Subtotal</th></tr></thead>
              <tbody>{c.detalle.map((d) => <tr key={d.id}><td>{d.descripcion}<div className="muted" style={{ fontSize: 12 }}>{d.marca} · {UNIDADES[d.unidad_medida]}</div></td><td className="num mono">{d.cantidad}</td><td className="num mono">{dinero(d.precio_unitario, c.moneda)}</td><td className="num mono">{dinero(d.subtotal, c.moneda)}</td></tr>)}
                <tr className="total"><td colSpan={3}>Monto financiado</td><td className="num mono">{dinero(c.monto_financiado, c.moneda)}</td></tr></tbody>
            </table>
          </div>
        </div>
        <div className="card" style={{ padding: 0 }}>
          <h3 style={{ padding: '16px 18px 0' }}>Cronograma de pagos</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>N.º</th><th>Vence</th><Th id="saldoInicial" num>Saldo ini.</Th><Th id="interes" num>Interés</Th><Th id="amortizacion" num>Amort.</Th><Th id="cuota" num>Cuota</Th><Th id="saldoFinal" num>Saldo fin.</Th><Th id="estado">Estado</Th></tr></thead>
              <tbody>
                {c.cronograma.map((q) => (
                  <tr key={q.id}><td>{q.numero_cuota}</td><td>{fecha(q.fecha_vencimiento)}</td><td className="num mono">{q.saldo_inicial}</td><td className="num mono">{q.interes}</td><td className="num mono">{q.amortizacion}</td><td className="num mono"><b>{q.cuota_mensual}</b></td><td className="num mono">{q.saldo_final}</td>
                    <td><Badge tipo={q.estado === 'PAGADA' ? 'b-ok' : ''}>{q.estado === 'PAGADA' ? 'Pagada' : 'Pendiente'}</Badge></td></tr>
                ))}
                <tr className="total">
                  <td colSpan={3}>TOTAL</td>
                  <td className="num mono">{dinero(sumInteres, c.moneda)}</td>
                  <td className="num mono">{dinero(sumAmort, c.moneda)}</td>
                  <td className="num mono">{dinero(sumCuota, c.moneda)}</td>
                  <td className="num mono">0.00</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}

/** C7. Detalle de compra y cronograma. */
export function CompraDetalle() {
  const { id } = useParams();
  const [c, setC] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { setError(''); get(`/compras/${id}`).then(setC).catch((e) => setError(e.message)); }, [id]);
  if (error) return <Alerta tipo="bad">{error}</Alerta>;
  if (!c) return <div className="card muted">Cargando compra…</div>;
  return (
    <PantallaCtx.Provider value="compra">
      <Encabezado titulo={`Compra #${c.id} · ${c.nombres} ${c.apellidos}`} sub={`Registrada el ${fechaHora(c.fecha_hora)} · TEA ${pct(c.tea_aplicada, 5)}`}>
        <Link className="btn btn-light" to="/negocio/compras">← Volver</Link>
        <button className="btn-light" onClick={() => window.print()}>Imprimir</button>
      </Encabezado>
      <CompraVista c={c} />
    </PantallaCtx.Provider>
  );
}

/** Listado de compras de la tienda. */
export function Compras() {
  const [lista, setLista] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [cliente, setCliente] = useState('');
  const [cargando, setCargando] = useState(true);
  const nav = useNavigate();
  useEffect(() => { get('/clientes').then(setClientes).catch(() => {}); }, []);
  useEffect(() => {
    setCargando(true);
    get(`/compras${cliente ? `?clienteId=${cliente}` : ''}`).then(setLista).catch(() => setLista([])).finally(() => setCargando(false));
  }, [cliente]);
  return (
    <PantallaCtx.Provider value="compras">
      <Encabezado titulo="Compras al crédito" sub="Todas las ventas fiadas con su tasa congelada." />
      <div className="card"><div className="grid g3">
        <Field id="cliente" label="Cliente"><select id="cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Todos</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.apellidos}, {c.nombres}</option>)}</select></Field>
      </div></div>
      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap">
          <table><thead><tr><th>Fecha y hora</th><th>Cliente</th><th>Productos</th><th>Modalidad</th><th>Tasa congelada</th><th className="num">Monto</th><th>Estado</th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id} className="clic" onClick={() => nav(`/negocio/compras/${c.id}`)}><td>{fechaHora(c.fecha_hora)}</td><td>{c.apellidos}, {c.nombres}</td><td className="muted" style={{ fontSize: 12, maxWidth: 280 }}>{c.productos}</td>
                  <td>{MODALIDAD[c.modalidad]}{c.modalidad === 'CUOTAS' ? ` (${c.cuotas_pagadas}/${c.n_cuotas})` : ''}</td><td>{tipoTasaTexto(c.tipo_tasa, c.tasa_interes, c.cap_dias)}</td><td className="num mono"><b>{dinero(c.monto_financiado, c.moneda)}</b></td>
                  <td><Badge tipo={c.estado === 'CANCELADA' ? 'b-ok' : 'b-info'}>{c.estado === 'CANCELADA' ? 'Cancelada' : 'Vigente'}</Badge></td></tr>
              ))}
              {!cargando && lista.length === 0 && <tr><td colSpan={7} className="muted">No hay compras registradas con ese filtro.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}
