import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { post } from '../api';
import { useAuth, INICIO } from '../auth';
import { Field, PantallaCtx, Tip, Alerta, BotonAyuda } from '../ui/ui';
import { ayuda } from '../ayuda';

function IconoOjo({ abierto }) {
  if (abierto) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconoCheck() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" strokeOpacity="0.45" />
      <path d="M8.5 12.5l2.3 2.3 4.7-5.1" />
    </svg>
  );
}

export default function Login() {
  const { usuario, entrar } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const registrado = params.get('registrado') || '';
  const expirada = params.get('expirada') === '1';
  const [username, setUsername] = useState(registrado);
  const [password, setPassword] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  if (usuario) return <Navigate to={INICIO[usuario.rol]} replace />;

  async function enviar(e) {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const r = await post('/auth/login', { username: username.trim(), password });
      entrar(r.token, r.usuario);
      nav(INICIO[r.usuario.rol]);
    } catch (err) { setError(err.message); } finally { setCargando(false); }
  }

  return (
    <PantallaCtx.Provider value="login">
      <div className="auth-split">
        <aside className="auth-hero">
          <Link to="/" className="auth-hero-brand">
            <span className="land-logo">F</span>
            <span>
              <strong>FIAME</strong>
              <small>CRÉDITO DE BARRIO</small>
            </span>
          </Link>

          <div className="auth-hero-body">
            <span className="auth-hero-pill">Comercios · Clientes · Plataforma</span>
            <h1>La confianza de tu barrio, ahora con claridad digital.</h1>
            <p>Modernizamos el cuaderno de fiado con cálculos exactos, estados de cuenta claros y un único acceso que detecta tu perfil automáticamente.</p>
            <ul className="auth-checks">
              <li><IconoCheck /><span>Cálculos exactos en base 360 y tasas a 7 decimales</span></li>
              <li><IconoCheck /><span>Cronograma francés, cortes automáticos y prelación Art. 1257°</span></li>
              <li><IconoCheck /><span>Portal solo lectura y simulador referencial para tus vecinos</span></li>
            </ul>
            <div className="auth-hero-loc">Perú · Transparencia Ley 28587 y protección de datos Ley 29733</div>
          </div>
        </aside>

        <main className="auth-pane">
          <div className="auth-pane-top">
            <Link to="/" className="btn btn-light btn-sm">← Volver al inicio</Link>
            <BotonAyuda />
          </div>

          <form className="auth-form" onSubmit={enviar}>
            <div className="auth-tabs" role="tablist" aria-label="Modo de acceso">
              <span className="auth-tab on" aria-current="page">Iniciar sesión</span>
              <Link to="/registro" className="auth-tab">Inscribir comercio</Link>
            </div>

            <div className="auth-form-head">
              <h2>Ingresa a tu cuenta</h2>
              <p className="sub">Ingresa con tu usuario y contraseña. FiaMe detecta automáticamente tu perfil (comercio, cliente o administrador).</p>
            </div>

            {registrado && <Alerta tipo="ok">Cuenta registrada correctamente para <b>{registrado}</b>. Inicia sesión con tu contraseña.</Alerta>}
            {expirada && !registrado && <Alerta tipo="info">Tu sesión expiró por seguridad. Vuelve a iniciar sesión.</Alerta>}

            <div className="grid" style={{ gap: 16 }}>
              <Field id="username" label="Usuario" requerido tipLado="arriba">
                <input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ej. rosa.bodega o juan.perez" aria-describedby="username-ayuda" />
              </Field>
              <Field id="password" label="Contraseña" requerido tipLado="arriba">
                <div className="pass-wrap">
                  <input
                    id="password"
                    type={ver ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-describedby="password-ayuda"
                  />
                  <button
                    type="button"
                    className="pass-eye"
                    onClick={() => setVer(!ver)}
                    aria-label={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    title={ver ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    <IconoOjo abierto={ver} />
                  </button>
                </div>
              </Field>
              <Alerta tipo="bad">{error}</Alerta>
              <button className="btn-primary auth-submit" disabled={cargando}>{cargando ? 'Ingresando…' : 'Acceder al sistema'}</button>
              <div className="login-foot muted">
                <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
                  <span>¿Nuevo comercio? <Link to="/registro"><b>Inscríbete aquí</b></Link></span>
                  <Tip texto={ayuda('login', 'registro')} lado="abajo" />
                </div>
                <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
                  <span>¿Eres cliente? Pide a tu tienda que active tu acceso.</span>
                  <Tip texto={ayuda('login', 'sinCuenta')} lado="abajo" />
                </div>
              </div>
            </div>
          </form>
        </main>
      </div>
    </PantallaCtx.Provider>
  );
}
