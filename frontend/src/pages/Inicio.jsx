import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../api';
import { dinero, hoyISO } from '../formato';
import { PantallaCtx, Encabezado, Dato, Tip } from '../ui/ui';
import { ayuda } from '../ayuda';
import { useAuth } from '../auth';

export default function Inicio() {
  const { usuario } = useAuth();
  const [d, setD] = useState(null);
  useEffect(() => { get(`/dashboard?fecha=${hoyISO()}`).then(setD); }, []);
  return (
    <PantallaCtx.Provider value="inicio">
      <Encabezado titulo={`Hola, ${usuario.tienda}`} sub="Resumen de la cartera de crédito de tu tienda.">
        <Link className="btn btn-primary" to="/negocio/venta">+ Venta al crédito</Link>
      </Encabezado>
      {d && (
        <>
          <div className="grid g4">
            <Dato id="clientes" label="Clientes activos" valor={d.clientes} grande />
            <Dato id="cartera" label="Cartera pendiente" valor={dinero(d.cartera)} grande />
            <Dato id="enMora" label="Clientes en mora" valor={d.en_mora} grande />
            <Dato id="cobrado" label="Total cobrado" valor={dinero(d.cobrado)} grande />
          </div>
          <div className="grid g2 mt">
            <div className="card">
              <h2 className="row" style={{ gap: 6 }}>Días de corte de tus clientes <Tip texto={ayuda('inicio', 'cortes')} /></h2>
              <div className="chips">{d.cortes.map((c) => <span key={c.dia_corte} className="chip">Día {c.dia_corte}: {c.clientes} cliente(s)</span>)}</div>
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
              {d.porMoneda && d.porMoneda.length > 1 && (
                <p className="muted mt" style={{ fontSize: 12 }}>Cartera por moneda: {d.porMoneda.map((m) => `${m.moneda} ${dinero(m.cartera, m.moneda)}`).join(' · ')}</p>
              )}
            </div>
          </div>
          {d.flujoCaja && d.flujoCaja.meses.length > 0 && (
            <div className="card mt" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="row" style={{ padding: '16px 18px 0', gap: 6 }}>
                <h2 style={{ margin: 0 }}>Proyección de flujo de caja (cobranza futura)</h2>
                <Tip texto={ayuda('inicio', 'flujoCaja')} />
                <span className="spacer" />
                <span className="muted" style={{ fontSize: 12.5 }}>VAN cartera (COK 15 %): <b>{dinero(d.flujoCaja.vanCartera)}</b></span>
              </div>
              <table className="mt">
                <thead><tr><th>Mes</th><th>Moneda</th><th className="num">Cuotas</th><th className="num">Capital</th><th className="num">Interés</th><th className="num">Flujo proyectado</th></tr></thead>
                <tbody>
                  {d.flujoCaja.meses.map((m) => (
                    <tr key={`${m.mes}-${m.moneda}`}>
                      <td className="mono">{m.mes}</td><td>{m.moneda}</td><td className="num">{m.cuotas}</td>
                      <td className="num">{dinero(m.capital, m.moneda)}</td><td className="num">{dinero(m.interes, m.moneda)}</td>
                      <td className="num"><b>{dinero(m.total, m.moneda)}</b></td>
                    </tr>
                  ))}
                  <tr className="total"><td colSpan={3}>TOTAL PROYECTADO</td><td className="num">{dinero(d.flujoCaja.totalCapital)}</td><td className="num">{dinero(d.flujoCaja.totalInteres)}</td><td className="num">{dinero(d.flujoCaja.totalPorCobrar)}</td></tr>
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </PantallaCtx.Provider>
  );
}
