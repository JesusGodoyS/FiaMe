import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { post } from '../api';
import { useAuth, INICIO } from '../auth';
import { Field, PantallaCtx, Tip, Alerta, BotonAyuda } from '../ui/ui';
import { ayuda } from '../ayuda';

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
      <div className="login-wrap">
        <div className="login">
          <div className="izq">
            <div className="brand" style={{ margin: 0 }}><div className="logo">F</div>FiaMe</div>
            <h2>La confianza de tu barrio, ahora con claridad digital.</h2>
            <p style={{ color: '#cfe6ec' }}>Modernizamos el cuaderno de fiado: cálculos exactos, estados de cuenta claros y la misma confianza entre vecinos y comerciantes.</p>
          </div>
          <form className="der" onSubmit={enviar}>
            <div className="row" style={{ flexWrap: 'nowrap' }}><h2 style={{ margin: 0, fontSize: 22 }}>Iniciar sesión</h2><span className="spacer" /><BotonAyuda /></div>
            <p className="sub" style={{ marginTop: 6 }}>Ingresa con tu usuario y contraseña. FiaMe detecta automáticamente tu perfil (comercio, cliente o administrador).</p>
            {registrado && <Alerta tipo="ok">Cuenta registrada correctamente para <b>{registrado}</b>. Inicia sesión con tu contraseña.</Alerta>}
            {expirada && !registrado && <Alerta tipo="info">Tu sesión expiró por seguridad. Vuelve a iniciar sesión.</Alerta>}
            <div className="grid" style={{ gap: 16 }}>
              <Field id="username" label="Usuario" requerido tipLado="der">
                <input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ej. rosa.bodega o juan.perez" aria-describedby="username-ayuda" />
              </Field>
              <Field id="password" label="Contraseña" requerido>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input id="password" type={ver ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="password-ayuda" />
                  <button type="button" className="btn-light btn-sm" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Ver'}</button>
                </div>
              </Field>
              <Alerta tipo="bad">{error}</Alerta>
              <button className="btn-primary" disabled={cargando}>{cargando ? 'Ingresando…' : 'Acceder al sistema'}</button>
              <div className="login-foot muted">
                <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
                  <span>¿Nuevo comercio? <Link to="/registro"><b>Inscríbete aquí</b></Link></span>
                  <Tip texto={ayuda('login', 'registro')} />
                </div>
                <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
                  <span>¿Eres cliente? Pide a tu tienda que active tu acceso.</span>
                  <Tip texto={ayuda('login', 'sinCuenta')} />
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}
