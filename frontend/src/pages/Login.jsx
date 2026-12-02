import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { post } from '../api';
import { useAuth, INICIO } from '../auth';
import { Field, PantallaCtx, Tip, Alerta, BotonAyuda } from '../ui/ui';
import { ayuda } from '../ayuda';

export default function Login({ admin = false }) {
  const { entrar } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const registrado = params.get('registrado') || '';
  const [perfil, setPerfil] = useState('COMERCIANTE');
  const [username, setUsername] = useState(registrado);
  const [password, setPassword] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setError('');
    setCargando(true);
    try {
      const r = await post('/auth/login', { username, password, perfil: admin ? 'ADMIN_SISTEMA' : perfil });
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
            <div className="row"><h2 style={{ margin: 0, fontSize: 22 }}>{admin ? 'Administrador de la plataforma' : 'Bienvenido de vuelta'}</h2><span className="spacer" /><BotonAyuda /></div>
            <p className="sub" style={{ marginTop: 6 }}>Ingresa con tu usuario y contraseña.</p>
            {registrado && <Alerta tipo="ok">Cuenta registrada correctamente para <b>{registrado}</b>. Inicia sesión con tu contraseña.</Alerta>}
            <div className="grid" style={{ gap: 16 }}>
              {!admin && (
                <Field id="perfil" label="Selecciona tu perfil de acceso" tipLado="der">
                  <div className="seg" role="radiogroup">
                    {[['COMERCIANTE', 'Comerciante'], ['CLIENTE', 'Cliente']].map(([k, t]) => (
                      <button type="button" key={k} role="radio" aria-checked={perfil === k} className={perfil === k ? 'on' : ''} onClick={() => setPerfil(k)}>{t}</button>
                    ))}
                  </div>
                </Field>
              )}
              <Field id="username" label="Usuario" requerido>
                <input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ej. rosa.bodega" aria-describedby="username-ayuda" />
              </Field>
              <Field id="password" label="Contraseña" requerido tipLado="der">
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input id="password" type={ver ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="password-ayuda" />
                  <button type="button" className="btn-light btn-sm" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Ver'}</button>
                </div>
              </Field>
              <Alerta tipo="bad">{error}</Alerta>
              <button className="btn-primary" disabled={cargando}>{cargando ? 'Ingresando…' : 'Acceder al sistema'}</button>
              <div className="row muted" style={{ justifyContent: 'center', fontSize: 12.5 }}>
                {admin ? <Link to="/login">Volver al acceso de comercios y clientes</Link> : (
                  <>
                    <span style={{ width: '100%', textAlign: 'center' }}>¿Nuevo comercio? <Link to="/registro"><b>Inscríbete aquí</b></Link> <Tip texto={ayuda('login', 'registro')} /></span>
                    <span>¿Eres cliente? Pide a tu tienda que active tu acceso.</span><Tip texto={ayuda('login', 'sinCuenta')} />
                    <span style={{ width: '100%', textAlign: 'center' }}><Link to="/login/admin">Administrador de plataforma</Link> <Tip texto={ayuda('login', 'adminLink')} /></span>
                  </>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}
