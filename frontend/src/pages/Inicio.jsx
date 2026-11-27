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
            </div>
          </div>
        </>
      )}
    </PantallaCtx.Provider>
  );
}
