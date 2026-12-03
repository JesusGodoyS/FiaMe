import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api';
import { dinero, hoyISO } from '../formato';
import { PantallaCtx, Encabezado, Dato, Tip, Badge, Alerta } from '../ui/ui';
import { ayuda } from '../ayuda';
import { useAuth } from '../auth';

export default function Inicio() {
  const { usuario } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const hoy = hoyISO();
  const mesActual = hoy.slice(0, 7);
  useEffect(() => {
    setError('');
    get(`/dashboard?fecha=${hoy}`).then(setD).catch((e) => setError(e.message));
  }, []);
  const hayVencidos = d?.flujoCaja?.meses?.some((m) => m.mes < mesActual);
  return (
    <PantallaCtx.Provider value="inicio">
      <Encabezado titulo={`Hola, ${usuario.tienda}`} sub="Resumen de la cartera de crédito de tu tienda.">
        <Link className="btn btn-primary" to="/negocio/venta">+ Venta al crédito</Link>
      </Encabezado>
      <Alerta tipo="bad">{error}</Alerta>
      {!d && !error && <div className="card muted">Cargando resumen de cartera…</div>}
      {d && (
        <>
          <div className="grid g4">
            <Dato id="clientes" label="Clientes activos" valor={d.clientes} grande />
            <Dato
              id="cartera"
              label="Cartera pendiente"
              valor={d.porMoneda && d.porMoneda.length > 0 ? d.porMoneda.map((m) => dinero(m.cartera, m.moneda)).join(' · ') : dinero(d.cartera)}
              grande
            />
            <Link to={d.en_mora > 0 ? '/negocio/clientes?situacion=EN_MORA' : '/negocio/clientes'} className={`kpi kpi-link${d.en_mora > 0 ? ' kpi-bad' : ''}`}>
              <div className="k">Clientes en mora <Tip texto={ayuda('inicio', 'enMora')} /></div>
              <div className="v" style={d.en_mora > 0 ? { color: 'var(--bad)' } : {}}>{d.en_mora}</div>
              <div className="s">{d.en_mora > 0 ? 'Ver clientes en mora →' : 'Sin clientes vencidos'}</div>
            </Link>
            <Dato
              id="cobrado"
              label="Total cobrado"
              valor={d.cobradoPorMoneda && d.cobradoPorMoneda.length > 0 ? d.cobradoPorMoneda.map((m) => dinero(m.cobrado, m.moneda)).join(' · ') : dinero(d.cobrado)}
              grande
            />
          </div>
          <div className="grid g2 mt">
            <div className="card">
              <h2 className="row" style={{ gap: 6 }}>Días de corte de tus clientes <Tip texto={ayuda('inicio', 'cortes')} /></h2>
              <div className="chips">{d.cortes.length > 0 ? d.cortes.map((c) => <span key={c.dia_corte} className="chip">Día {c.dia_corte}: {c.clientes} cliente(s)</span>) : <span className="muted">Aún no tienes clientes activos.</span>}</div>
              <p className="muted mt">En cada fecha de corte genera los listados de pago desde <Link to="/negocio/corte">Corte del ciclo</Link>.</p>
            </div>
            <div className="card">
              <h2>Accesos rápidos</h2>
              <div className="chips">
                <Link className="btn btn-light btn-sm" to="/negocio/clientes/nuevo">Nuevo cliente</Link>
                <Link className="btn btn-light btn-sm" to="/negocio/catalogo/nuevo">Nuevo producto</Link>
                <Link className="btn btn-light btn-sm" to="/negocio/pago">Registrar pago</Link>
                <Link className="btn btn-light btn-sm" to="/negocio/estados">Estados de cuenta</Link>
              </div>
            </div>
          </div>
          {d.flujoCaja && d.flujoCaja.meses.length > 0 && (
            <div className="card mt" style={{ padding: 0 }}>
              <div className="row" style={{ padding: '16px 18px 0', gap: 6 }}>
                <h2 style={{ margin: 0 }}>Proyección de flujo de caja ({hayVencidos ? 'vencida y cobranza futura' : 'cobranza futura'})</h2>
                <Tip texto={ayuda('inicio', 'flujoCaja')} />
                <span className="spacer" />
                <span className="muted" style={{ fontSize: 12.5 }}>
                  VAN cartera (COK 15 %):{' '}
                  <b className="mono">
                    {(d.flujoCaja.totalesPorMoneda && d.flujoCaja.totalesPorMoneda.length > 0)
                      ? d.flujoCaja.totalesPorMoneda.map((t) => dinero(t.vanCartera, t.moneda)).join(' · ')
                      : dinero(d.flujoCaja.vanCartera)}
                  </b>
                </span>
              </div>
              <div className="table-wrap mt">
                <table>
                  <thead><tr><th>Mes</th><th>Moneda</th><th className="num">Cuotas</th><th className="num">Capital</th><th className="num">Interés</th><th className="num">Flujo proyectado</th></tr></thead>
                  <tbody>
                    {d.flujoCaja.meses.map((m) => {
                      const vencido = m.mes < mesActual;
                      return (
                        <tr key={`${m.mes}-${m.moneda}`}>
                          <td className="mono">
                            {m.mes}{' '}
                            {vencido && <Badge tipo="b-warn">Vencido</Badge>}
                          </td>
                          <td>{m.moneda}</td>
                          <td className="num mono">{m.cuotas}</td>
                          <td className="num mono">{dinero(m.capital, m.moneda)}</td>
                          <td className="num mono">{dinero(m.interes, m.moneda)}</td>
                          <td className="num mono"><b>{dinero(m.total, m.moneda)}</b></td>
                        </tr>
                      );
                    })}
                    {(d.flujoCaja.totalesPorMoneda || [{ moneda: 'PEN', totalCapital: d.flujoCaja.totalCapital, totalInteres: d.flujoCaja.totalInteres, totalPorCobrar: d.flujoCaja.totalPorCobrar }]).map((t) => (
                      <tr key={`tot-${t.moneda}`} className="total">
                        <td colSpan={3}>TOTAL PROYECTADO ({t.moneda})</td>
                        <td className="num mono">{dinero(t.totalCapital, t.moneda)}</td>
                        <td className="num mono">{dinero(t.totalInteres, t.moneda)}</td>
                        <td className="num mono">{dinero(t.totalPorCobrar, t.moneda)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="muted" style={{ padding: '10px 18px 14px', margin: 0, fontSize: 12 }}>
                Descuento al COK 15 % anual en base 360 días. {hayVencidos ? 'Los meses marcados como Vencido corresponden a cuotas ya exigibles valoradas en t = 0 (sin incluir intereses moratorios acumulados).' : ''}
              </p>
            </div>
          )}
        </>
      )}
    </PantallaCtx.Provider>
  );
}
