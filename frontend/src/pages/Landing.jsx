import { useState } from 'react';
import { Link } from 'react-router-dom';

const MODULOS = [
  { id: 'resumen', grupo: 'Operación', nombre: 'Resumen y flujo', badge: '5 activos' },
  { id: 'venta', grupo: 'Operación', nombre: 'Venta al crédito', badge: 'Francés' },
  { id: 'estado', grupo: 'Gestión', nombre: 'Estado de cuenta', badge: 'Corte 20' },
  { id: 'pago', grupo: 'Gestión', nombre: 'Registrar pago', badge: 'Art. 1257°' },
  { id: 'simulador', grupo: 'Portal cliente', nombre: 'Simulador cliente', badge: 'Solo lectura' },
];

const EXTRAS = ['Catálogo', 'Clientes', 'Corte diario', 'Auditoría', 'Multi-tienda', 'Tope BCRP', 'PEN / USD'];

const PASOS = [
  ['01', 'Inscribe tu comercio', 'Crea tu usuario con tu RUC y datos del negocio en menos de un minuto. Sin tarjetas ni comisiones ocultas.'],
  ['02', 'Configura productos y clientes', 'Define precio contado y crédito, límites, tasas (nominal o efectiva bajo tope BCRP) y días de corte y pago.'],
  ['03', 'Registra ventas al crédito', 'Vende a fin de mes o en cuotas francesas con período de gracia capitalizado. Cada compra congela su tasa.'],
  ['04', 'Emite cortes y cobra exacto', 'Genera listados de pago en cada corte, controla la mora diaria e imputa cada cobro por prelación legal.'],
];

const FAQS = [
  [
    '¿Cómo se calculan los intereses y las cuotas?',
    'FiaMe aplica ingeniería económica rigurosa en año comercial de 360 días y mes de 30 días, con tasas a 7 decimales y montos redondeados a 2 decimales. Las compras a fin de mes devengan interés por días exactos; las compras en cuotas capitalizan los días de gracia total y generan cuotas constantes bajo el método francés vencido simple ordinario.',
  ],
  [
    '¿Qué pasa si un cliente se atrasa en su pago?',
    'Desde el día siguiente a la fecha límite se calcula interés moratorio diario sobre el total exigible con la tasa moratoria congelada de cada compra. Además, el sistema bloquea preventivamente nuevas compras fiadas hasta que el cliente regularice su deuda.',
  ],
  [
    '¿Cómo se aplica la prelación legal de pagos?',
    'Conforme al Art. 1257° del Código Civil y las reglas de crédito del sistema, todo cobro cubre estrictamente 1.º interés moratorio, 2.º interés compensatorio y 3.º capital. No se permiten pagos parciales para mantener trazabilidad exacta en cada ciclo.',
  ],
  [
    '¿Qué ocurre si cambio la tasa de un cliente en su ficha?',
    'Por transparencia contractual (Ley N.º 28587), el cambio solo rige para compras futuras. Cada compra guarda congeladas su tasa pactada, TEA, TEM y TEA moratoria históricas, por lo que los cronogramas ya emitidos jamás se alteran.',
  ],
  [
    '¿Cómo ingresa un vecino cliente a revisar su cuenta?',
    'La tienda activa el usuario de consulta al registrar al vecino. Con esas credenciales el cliente entra desde el mismo inicio de sesión unificado para ver su línea disponible, descargar estados de cuenta en PDF, revisar comprobantes y simular compras referenciales sin generar deuda.',
  ],
  [
    '¿Qué respaldo normativo y de seguridad ofrece FiaMe?',
    'Integra validación de topes BCRP (Circular N.º 0008-2021-BCRP), consentimiento obligatorio de datos personales (Ley N.º 29733 y D. S. N.º 016-2024-JUS), contraseñas cifradas con bcrypt, autenticación JWT, aislamiento multi-tienda y bitácora completa de auditoría.',
  ],
];

const FLUJO_BARRAS = [
  { mes: 'Oct', cap: 30.4, int: 0.64, tot: 'S/ 31.04', venc: true },
  { mes: 'Nov', cap: 1008.89, int: 51.38, tot: 'S/ 1,060.27' },
  { mes: 'Dic', cap: 1034.29, int: 26.03, tot: 'S/ 1,060.32' },
];

function PreviewContenido({ tab }) {
  if (tab === 'resumen') {
    return (
      <div className="pv-body">
        <div className="pv-head">
          <div>
            <h3>Resumen de cartera</h3>
            <p className="pv-sub">Bodega Doña Rosa · 5 clientes activos · PEN</p>
          </div>
          <span className="pv-tag-ok">VAN cartera (COK 15 %): S/ 64.95</span>
        </div>
        <div className="pv-kpis">
          <div className="pv-kpi"><span>CARTERA PENDIENTE</span><b className="mono">S/ 2,073.58</b><small>Capital vigente</small></div>
          <div className="pv-kpi"><span>TOTAL COBRADO</span><b className="mono">S/ 1,227.51</b><small>3 pagos registrados</small></div>
          <div className="pv-kpi"><span>CLIENTES ACTIVOS</span><b className="mono">5</b><small>Cortes día 5 y 20</small></div>
          <div className="pv-kpi pv-kpi-bad"><span>EN MORA</span><b className="mono">1</b><small>Bloqueo automático</small></div>
        </div>
        <div className="pv-grid2">
          <div className="pv-box">
            <div className="pv-box-t">Flujo de caja proyectado</div>
            <div className="pv-box-s">Capital vs. interés por mes (base 360)</div>
            <div className="pv-bars">
              {FLUJO_BARRAS.map((b) => (
                <div className="pv-bar-col" key={b.mes}>
                  <div className="pv-bar-val mono">{b.tot}</div>
                  <div className="pv-bar-track">
                    <div className="pv-bar-cap" style={{ height: `${Math.max(12, Math.round((b.cap / 1100) * 100))}%` }} />
                    <div className="pv-bar-int" style={{ height: `${Math.max(6, Math.round((b.int / 1100) * 100) + 6)}%` }} />
                  </div>
                  <div className="pv-bar-lbl">{b.mes}{b.venc ? ' · Venc.' : ''}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="pv-box">
            <div className="pv-box-t">Próximos vencimientos</div>
            <div className="pv-list">
              <div><div><b>Ruiz Silva, Carlos</b><small>Corte 20/11 · Pago 26/11</small></div><span className="pv-pill mono">S/ 392.36</span></div>
              <div><div><b>Quispe Huamán, María</b><small>Cuota 2/3 + Fin de mes</small></div><span className="pv-pill mono">S/ 371.72</span></div>
              <div><div><b>Pérez Quispe, Juan</b><small>Cuota 2/3 · TNA 36 % cong.</small></div><span className="pv-pill mono">S/ 357.38</span></div>
            </div>
          </div>
        </div>
        <div className="pv-banner-warn">
          <span><b>1 cliente en mora</b> — Flores Rojas, Pedro acumula 31 días de atraso (S/ 31.87). Nuevas compras bloqueadas.</span>
        </div>
      </div>
    );
  }
  if (tab === 'venta') {
    return (
      <div className="pv-body">
        <div className="pv-head">
          <div><h3>Venta al crédito en cuotas</h3><p className="pv-sub">Juan Carlos Pérez · Licuadora 1.25 L (S/ 199.00) · 3 cuotas</p></div>
          <span className="pv-tag-ok">Tasa congelada al confirmar</span>
        </div>
        <div className="pv-kpis">
          <div className="pv-kpi"><span>TOTAL COMPRA</span><b className="mono">S/ 199.00</b><small>Precio crédito</small></div>
          <div className="pv-kpi"><span>GRACIA TOTAL</span><b className="mono">32 días</b><small>Cap. S/ 207.50</small></div>
          <div className="pv-kpi"><span>CUOTA MENSUAL</span><b className="mono">S/ 74.77</b><small>Interés total S/ 25.32</small></div>
          <div className="pv-kpi"><span>TCEA / VAN</span><b className="mono">0.6010504</b><small>VAN COK 15 %: S/ 17.46</small></div>
        </div>
        <div className="pv-table-box">
          <table>
            <thead><tr><th>Cuota</th><th>Vence</th><th className="num">Saldo ini.</th><th className="num">Interés</th><th className="num">Amort.</th><th className="num">Cuota</th><th className="num">Saldo fin.</th></tr></thead>
            <tbody>
              <tr><td>1</td><td>26/01/2027</td><td className="num mono">207.50</td><td className="num mono">8.30</td><td className="num mono">66.47</td><td className="num mono"><b>74.77</b></td><td className="num mono">141.03</td></tr>
              <tr><td>2</td><td>26/02/2027</td><td className="num mono">141.03</td><td className="num mono">5.64</td><td className="num mono">69.13</td><td className="num mono"><b>74.77</b></td><td className="num mono">71.90</td></tr>
              <tr><td>3</td><td>26/03/2027</td><td className="num mono">71.90</td><td className="num mono">2.88</td><td className="num mono">71.90</td><td className="num mono"><b>74.78</b></td><td className="num mono">0.00</td></tr>
              <tr className="total"><td colSpan={3}>TOTAL CRONOGRAMA</td><td className="num mono">S/ 16.82</td><td className="num mono">S/ 207.50</td><td className="num mono">S/ 224.32</td><td className="num mono">0.00</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  if (tab === 'estado') {
    return (
      <div className="pv-body">
        <div className="pv-head">
          <div><h3>Estado de cuenta del ciclo</h3><p className="pv-sub">Carlos Ruiz Silva · Corte 20/10/2026 · Pagar hasta 26/10/2026</p></div>
          <span className="pv-tag-ok">Descargable en PDF</span>
        </div>
        <div className="pv-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
          <div className="pv-kpi"><span>TOTAL EXIGIBLE</span><b className="mono">S/ 520.62</b><small>Monto exacto del ciclo</small></div>
          <div className="pv-kpi"><span>COMPRAS + CUOTA</span><b className="mono">S/ 487.05</b><small>5 partidas ordenadas</small></div>
          <div className="pv-kpi"><span>INTERESES</span><b className="mono">S/ 33.57</b><small>TEA 42.57609 %</small></div>
        </div>
        <div className="pv-table-box">
          <table>
            <thead><tr><th>Fecha</th><th>Concepto</th><th className="num">Días</th><th className="num">Compra</th><th className="num">Interés</th><th className="num">Total</th></tr></thead>
            <tbody>
              <tr><td>15/09</td><td>Cuota 1 de 3 · Cocina a gas</td><td className="num mono">30*</td><td className="num mono">327.05</td><td className="num mono">30.33</td><td className="num mono"><b>357.38</b></td></tr>
              <tr><td>22/09</td><td>Arroz, azúcar, aceite (fin de mes)</td><td className="num mono">34</td><td className="num mono">48.00</td><td className="num mono">1.64</td><td className="num mono"><b>49.64</b></td></tr>
              <tr><td>05/10</td><td>Leche evaporada, huevos</td><td className="num mono">21</td><td className="num mono">36.00</td><td className="num mono">0.75</td><td className="num mono"><b>36.75</b></td></tr>
              <tr><td>12/10</td><td>Detergente, papel, jabón</td><td className="num mono">14</td><td className="num mono">46.00</td><td className="num mono">0.64</td><td className="num mono"><b>46.64</b></td></tr>
              <tr className="total"><td colSpan={3}>TOTAL A PAGAR AL 26/10/2026</td><td className="num mono">S/ 487.05</td><td className="num mono">S/ 33.57</td><td className="num mono">S/ 520.62</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  if (tab === 'pago') {
    return (
      <div className="pv-body">
        <div className="pv-head">
          <div><h3>Cobro con prelación legal (Art. 1257° C.C.)</h3><p className="pv-sub">Pago el 31/10/2026 · 5 días de atraso · Yape Op. 81726354</p></div>
          <span className="pv-tag-ok">Sin pagos parciales</span>
        </div>
        <div className="pv-kpis" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
          <div className="pv-kpi pv-kpi-bad"><span>1.º MORA (5 DÍAS)</span><b className="mono">S/ 2.23</b><small>TEA mora 36 %</small></div>
          <div className="pv-kpi"><span>2.º INTERÉS</span><b className="mono">S/ 33.57</b><small>Compensatorio</small></div>
          <div className="pv-kpi"><span>3.º CAPITAL</span><b className="mono">S/ 487.05</b><small>Amortización</small></div>
          <div className="pv-kpi"><span>TOTAL COBRADO</span><b className="mono">S/ 522.85</b><small>Comprobante #000001</small></div>
        </div>
        <div className="pv-banner-ok">
          Pago exacto verificado. Al confirmar se marcan pagadas las 5 partidas del corte, se libera el crédito disponible y se registra el evento en auditoría.
        </div>
      </div>
    );
  }
  return (
    <div className="pv-body">
      <div className="pv-head">
        <div><h3>Portal y simulador del vecino cliente</h3><p className="pv-sub">Carlos Ruiz Silva · Bodega Doña Rosa · Solo lectura (no genera deuda)</p></div>
        <span className="pv-tag-blue">Solo lectura</span>
      </div>
      <div className="pv-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
        <div className="pv-kpi"><span>DISPONIBLE</span><b className="mono">S/ 1,281.95</b><small>Uso de línea: 36 %</small></div>
        <div className="pv-kpi"><span>CUOTA ESTIMADA</span><b className="mono">S/ 72.53</b><small>Licuadora en 3 cuotas</small></div>
        <div className="pv-kpi"><span>TCEA ANUAL</span><b className="mono">0.4256579</b><small>Transparencia total</small></div>
      </div>
      <div className="pv-banner-blue">
        El cliente consulta su deuda en todas sus tiendas afiliadas y simula cuotas antes de acercarse al local, sin exponer el VAN interno del comercio.
      </div>
    </div>
  );
}

export default function Landing() {
  const [tab, setTab] = useState('resumen');
  const [clientes, setClientes] = useState(40);
  const [faqOpen, setFaqOpen] = useState(0);

  const costoPorCliente = (39 / clientes).toFixed(2);

  return (
    <div className="land">
      <header className="land-nav">
        <div className="land-in land-nav-row">
          <a href="#top" className="land-brand">
            <span className="land-logo">F</span>
            <span>
              <strong>FIAME</strong>
              <small>CRÉDITO DE BARRIO</small>
            </span>
          </a>
          <nav className="land-links" aria-label="Navegación principal">
            <a href="#modulos">Módulos</a>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#plan">Plan</a>
            <a href="#para-clientes">Para clientes</a>
            <a href="#preguntas">Preguntas</a>
          </nav>
          <div className="land-nav-actions">
            <Link className="land-link-cta" to="/registro">Inscribir comercio</Link>
            <Link className="land-btn-primary" to="/login">Ingresar</Link>
          </div>
        </div>
      </header>

      <section id="top" className="land-hero">
        <div className="land-in land-hero-grid">
          <div className="land-hero-copy">
            <div className="land-eyebrow">CRÉDITO COMERCIAL PARA COMERCIOS DE BARRIO · PERÚ</div>
            <h1>Tu cuaderno de fiado, con claridad financiera.</h1>
            <p className="land-lead">
              Registra ventas a fin de mes o en cuotas (método francés), emite estados de cuenta automáticos en cada corte y cobra con prelación legal. Sin comisiones por venta.
            </p>
            <div className="land-hero-ctas">
              <Link className="land-btn-white" to="/registro">Inscribir mi comercio →</Link>
              <Link className="land-btn-ghost" to="/login">Ingresar al sistema</Link>
            </div>
            <div className="land-stats">
              <div><strong className="mono">0 %</strong><span>comisión sobre tus ventas</span></div>
              <div><strong className="mono">7 dec.</strong><span>precisión en tasas · base 360</span></div>
              <div><strong className="mono">S/ 39</strong><span>al mes, todo incluido</span></div>
            </div>
          </div>

          <div className="hero-stage" aria-hidden="true">
            <div className="hc hc-main">
              <div className="hc-top">
                <span>Bodega Doña Rosa</span>
                <span className="hc-pill">ejemplo</span>
              </div>
              <div className="hc-lbl">Cartera pendiente del mes</div>
              <div className="hc-val mono">S/ 2,073.58</div>
              <div className="hc-bar"><div style={{ width: '80%' }} /></div>
              <div className="hc-rows">
                <div>
                  <span><b>Carlos Ruiz Silva</b><small>Yape · Prelación Art. 1257°</small></span>
                  <b className="hc-pos mono">+S/ 522.85</b>
                </div>
                <div>
                  <span><b>Juan Carlos Pérez</b><small>Efectivo · Cuota 1 de 3</small></span>
                  <b className="hc-pos mono">+S/ 358.91</b>
                </div>
              </div>
            </div>

            <div className="hc hc-left">
              <span className="hc-chip">Método francés · Gracia total</span>
              <div className="hc-prod">Cocina a gas 4 hornillas</div>
              <div className="hc-meta">3 cuotas · TNA 36 % cap. mensual</div>
              <div className="hc-foot">
                <strong className="mono">S/ 357.38 / mes</strong>
                <span className="hc-tcea mono">TCEA 42.58 %</span>
              </div>
            </div>

            <div className="hc hc-right">
              <span className="hc-lbl-sm">VAN CARTERA (COK 15 %)</span>
              <strong className="mono hc-van">+S/ 64.95</strong>
              <small>Base 360 · Redondeo comercial</small>
            </div>
          </div>
        </div>
      </section>

      <section id="modulos" className="land-sec land-sec-soft">
        <div className="land-in">
          <div className="land-center">
            <h2>Los cinco módulos que más se usan</h2>
            <p className="land-sub">Haz clic en cualquiera del menú y míralo con los datos demostrativos de Bodega Doña Rosa.</p>
          </div>
          <div className="preview-frame">
            <div className="pf-bar">
              <div className="pf-dots"><span /><span /><span /></div>
              <div className="pf-url mono">fiame / {tab}</div>
              <span className="pf-demo">datos de ejemplo</span>
            </div>
            <div className="pf-grid">
              <aside className="pf-side">
                {['Operación', 'Gestión', 'Portal cliente'].map((g) => (
                  <div key={g} className="pf-group">
                    <div className="pf-group-t">{g}</div>
                    {MODULOS.filter((m) => m.grupo === g).map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        className={`pf-tab${tab === m.id ? ' on' : ''}`}
                        onClick={() => setTab(m.id)}
                      >
                        <span>{m.nombre}</span>
                        <small>{m.badge}</small>
                      </button>
                    ))}
                  </div>
                ))}
                <div className="pf-extras">
                  <div className="pf-group-t">Incluye además</div>
                  <div className="pf-chips">{EXTRAS.map((x) => <span key={x}>{x}</span>)}</div>
                </div>
              </aside>
              <PreviewContenido tab={tab} />
            </div>
          </div>
        </div>
      </section>

      <section id="como-funciona" className="land-sec">
        <div className="land-in">
          <h2 style={{ marginBottom: 24 }}>Del fiado al cobro, sin salir del panel</h2>
          <div className="land-steps">
            {PASOS.map(([n, t, d]) => (
              <div className="land-step" key={n}>
                <span className="land-step-n mono">{n}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="plan" className="land-sec land-sec-dark">
        <div className="land-in land-plan-grid">
          <div>
            <div className="land-eyebrow">PLAN TRANSPARENTE · SIN COMISIONES</div>
            <h2>¿A cuántos clientes les fías al mes?</h2>
            <p className="land-lead" style={{ maxWidth: 460 }}>
              Pagas una sola tarifa fija mensual sin importar cuántos clientes, productos ni ventas gestiones. Ningún cobro lleva comisión sobre tus ventas.
            </p>
            <div className="land-slider-wrap">
              <div className="land-slider-top">
                <span>Clientes activos en tu tienda</span>
                <strong className="mono">{clientes} clientes</strong>
              </div>
              <input
                type="range"
                min={10}
                max={200}
                step={5}
                value={clientes}
                aria-label="Cantidad de clientes activos"
                onChange={(e) => setClientes(Number(e.target.value))}
              />
              <div className="land-presets">
                {[['Bodega (25)', 25], ['Panadería (50)', 50], ['Minimarket (120)', 120]].map(([lbl, n]) => (
                  <button type="button" key={n} className={clientes === n ? 'on' : ''} onClick={() => setClientes(n)}>{lbl}</button>
                ))}
              </div>
            </div>
          </div>

          <div className="land-plan-card">
            <div className="land-plan-head">
              <span>Plan Comercio Todo Incluido</span>
              <span className="land-plan-tag">Tarifa única</span>
            </div>
            <div className="land-price mono">S/ 39.00 <small>/ mes</small></div>
            <div className="land-plan-metrics">
              <div><strong className="mono">S/ {costoPorCliente}</strong><span>por cliente al mes</span></div>
              <div><strong>Sin límite</strong><span>clientes y productos</span></div>
            </div>
            <ul className="land-plan-list">
              <li>Motor financiero base 360 y tasas a 7 decimales</li>
              <li>Ventas a fin de mes y cuotas (método francés + gracia)</li>
              <li>Flujo de caja proyectado y VAN en PEN y USD</li>
              <li>Portal de consulta y simulador para tus vecinos</li>
            </ul>
            <Link className="land-btn-white land-btn-full" to="/registro">Inscribir mi comercio ahora →</Link>
          </div>
        </div>
      </section>

      <section id="para-clientes" className="land-sec">
        <div className="land-in">
          <div className="land-client-box">
            <div>
              <div className="land-eyebrow-dark">¿YA COMPRAS FIADO EN UNA TIENDA FIAME?</div>
              <h2>Tu crédito, claro y en tu cuenta</h2>
              <p>
                Si tu bodega o comercio usa FiaMe, ingresa con tu usuario para ver tu línea disponible, descargar tus estados de cuenta en PDF, consultar tus comprobantes de pago y simular próximas compras sin generar deuda.
              </p>
            </div>
            <Link className="land-btn-primary land-btn-lg" to="/login">Entrar a mi cuenta →</Link>
          </div>
        </div>
      </section>

      <section id="preguntas" className="land-sec land-sec-faq">
        <div className="land-in land-faq-grid">
          <div>
            <div className="land-eyebrow-dark">PREGUNTAS FRECUENTES</div>
            <h2>Antes de empezar</h2>
            <p className="muted">Lo que más preguntan comerciantes y vecinos sobre cómo funciona el crédito en FiaMe.</p>
          </div>
          <div className="land-faq-list">
            {FAQS.map(([q, a], idx) => {
              const open = faqOpen === idx;
              return (
                <div className={`land-faq-item${open ? ' open' : ''}`} key={q}>
                  <button type="button" onClick={() => setFaqOpen(open ? -1 : idx)} aria-expanded={open}>
                    <span>{q}</span>
                    <span className="land-faq-ico">{open ? '−' : '+'}</span>
                  </button>
                  {open && <p>{a}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="land-foot">
        <div className="land-in land-foot-row">
          <div className="land-brand land-brand-dark">
            <span className="land-logo land-logo-dark">F</span>
            <span>
              <strong>FIAME</strong>
              <small>CRÉDITO DE BARRIO</small>
            </span>
          </div>
          <div className="land-foot-links">
            <a href="#modulos">Módulos</a>
            <a href="#como-funciona">Cómo funciona</a>
            <Link to="/registro">Inscribir comercio</Link>
            <Link to="/login">Ingresar</Link>
            <span>© 2026 FiaMe · Perú</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
