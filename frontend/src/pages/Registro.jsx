import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { post } from '../api';
import { Field, PantallaCtx, Alerta, BotonAyuda, useForm } from '../ui/ui';

const GIROS = ['Bodega', 'Panadería', 'Carnicería', 'Pollería', 'Pescadería', 'Frutería', 'Botica', 'Bazar', 'Licorería', 'Peluquería', 'Spa', 'Minimarket', 'Otro'];

/** Pantalla pública de inscripción de un nuevo usuario comerciante y su comercio. */
export default function Registro() {
  const nav = useNavigate();
  const f = useForm({
    ruc: '', razonSocial: '', nombreComercial: '', giroNegocio: 'Bodega',
    direccion: '', telefono: '', correo: '', username: '', password: '', confirmarPassword: '',
  });
  const [cargando, setCargando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    f.limpiar();
    if (f.v.password !== f.v.confirmarPassword) {
      f.fallo({ message: 'Las contraseñas no coinciden', campo: 'confirmarPassword' });
      return;
    }
    setCargando(true);
    try {
      const r = await post('/auth/registro', f.v);
      nav(`/login?registrado=${encodeURIComponent(r.usuario.username)}`);
    } catch (err) {
      f.fallo(err);
    } finally {
      setCargando(false);
    }
  };

  const E = f.errores;
  return (
    <PantallaCtx.Provider value="registro">
      <div className="login-wrap" style={{ alignItems: 'flex-start', paddingTop: 28, paddingBottom: 36 }}>
        <div style={{ width: 'min(920px, 100%)' }}>
          <div className="row" style={{ marginBottom: 18 }}>
            <Link to="/" className="brand" style={{ margin: 0, color: 'var(--primary)' }}><div className="logo" style={{ border: '1px solid #d7e4ef' }}>F</div>FiaMe</Link>
            <span className="spacer" />
            <div className="auth-tabs auth-tabs-sm" role="tablist" aria-label="Acceso">
              <Link to="/login" className="auth-tab">Iniciar sesión</Link>
              <span className="auth-tab on" aria-current="page">Inscribir comercio</span>
            </div>
            <Link className="btn btn-light btn-sm" to="/">← Inicio</Link>
            <BotonAyuda />
          </div>
          <form onSubmit={enviar}>
            <div className="card">
              <h1 style={{ margin: 0, fontSize: 22 }}>Inscribir nuevo comercio y usuario</h1>
              <p className="sub" style={{ marginTop: 4 }}>Crea tu usuario y contraseña para gestionar el crédito de tu negocio en FiaMe.</p>
              <h2 className="mt">1. Datos de tu negocio</h2>
              <div className="grid g3">
                <Field id="ruc" label="RUC" requerido error={E.ruc} tipLado="der"><input id="ruc" inputMode="numeric" maxLength={11} value={f.v.ruc} onChange={f.set('ruc')} placeholder="ej. 10456789012" /></Field>
                <Field id="razonSocial" label="Razón social" requerido error={E.razonSocial} className="span2"><input id="razonSocial" value={f.v.razonSocial} onChange={f.set('razonSocial')} placeholder="Nombre legal registrado en SUNAT" /></Field>
                <Field id="nombreComercial" label="Nombre comercial" requerido error={E.nombreComercial}><input id="nombreComercial" value={f.v.nombreComercial} onChange={f.set('nombreComercial')} placeholder="ej. Bodega Mi Barrio" /></Field>
                <Field id="giroNegocio" label="Giro del negocio" requerido error={E.giroNegocio}>
                  <select id="giroNegocio" value={f.v.giroNegocio} onChange={f.set('giroNegocio')}>{GIROS.map((g) => <option key={g}>{g}</option>)}</select>
                </Field>
                <Field id="telefono" label="Teléfono" error={E.telefono}><input id="telefono" inputMode="tel" value={f.v.telefono} onChange={f.set('telefono')} placeholder="9 dígitos" /></Field>
                <Field id="direccion" label="Dirección" requerido error={E.direccion} className="span2"><input id="direccion" value={f.v.direccion} onChange={f.set('direccion')} placeholder="Ubicación del local" /></Field>
                <Field id="correo" label="Correo" error={E.correo} tipLado="abajo"><input id="correo" type="email" value={f.v.correo} onChange={f.set('correo')} placeholder="contacto@negocio.pe" /></Field>
              </div>
            </div>
            <div className="card">
              <h2>2. Credenciales de acceso (login y contraseña)</h2>
              <div className="grid g3">
                <Field id="username" label="Usuario (login)" requerido error={E.username} tipLado="der"><input id="username" autoComplete="username" value={f.v.username} onChange={f.set('username')} placeholder="ej. bodega.mibarrio" /></Field>
                <Field id="password" label="Contraseña" requerido error={E.password}><input id="password" type="password" autoComplete="new-password" value={f.v.password} onChange={f.set('password')} /></Field>
                <Field id="confirmarPassword" label="Confirmar contraseña" requerido error={E.confirmarPassword} tipLado="arriba"><input id="confirmarPassword" type="password" autoComplete="new-password" value={f.v.confirmarPassword} onChange={f.set('confirmarPassword')} /></Field>
              </div>
              <Alerta tipo="bad">{f.error}</Alerta>
              <div className="row mt">
                <span className="muted" style={{ fontSize: 12.5 }}>¿Eres vecino cliente? Tu bodega crea tu acceso de consulta al registrarte.</span>
                <span className="spacer" />
                <Link className="btn btn-light" to="/login">Cancelar</Link>
                <button className="btn-primary" disabled={cargando}>{cargando ? 'Creando cuenta…' : 'Registrar cuenta'}</button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </PantallaCtx.Provider>
  );
}
