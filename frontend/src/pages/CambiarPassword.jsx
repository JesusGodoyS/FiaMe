import { useState } from 'react';
import { post } from '../api';
import { Field, PantallaCtx, Encabezado, Alerta, useForm } from '../ui/ui';

export default function CambiarPassword() {
  const f = useForm({ actual: '', nueva: '', confirmar: '' });
  const [ok, setOk] = useState('');
  const enviar = async (e) => {
    e.preventDefault(); f.limpiar(); setOk('');
    if (f.v.nueva !== f.v.confirmar) { f.fallo({ message: 'Las contraseñas no coinciden', campo: 'confirmar' }); return; }
    try { await post('/auth/cambiar-password', { actual: f.v.actual, nueva: f.v.nueva }); setOk('Contraseña actualizada.'); f.setV({ actual: '', nueva: '', confirmar: '' }); } catch (err) { f.fallo(err); }
  };
  return (
    <PantallaCtx.Provider value="password">
      <Encabezado titulo="Cambiar contraseña" sub="Tu contraseña se guarda cifrada con bcrypt." />
      <form className="card" style={{ maxWidth: 520 }} onSubmit={enviar}>
        <div className="grid">
          <Field id="actual" label="Contraseña actual" requerido error={f.errores.actual}><input id="actual" type="password" value={f.v.actual} onChange={f.set('actual')} /></Field>
          <Field id="nueva" label="Nueva contraseña" requerido error={f.errores.nueva}><input id="nueva" type="password" value={f.v.nueva} onChange={f.set('nueva')} /></Field>
          <Field id="confirmar" label="Confirmar contraseña" requerido error={f.errores.confirmar}><input id="confirmar" type="password" value={f.v.confirmar} onChange={f.set('confirmar')} /></Field>
          <Alerta tipo="bad">{f.error}</Alerta><Alerta tipo="ok">{ok}</Alerta>
          <button className="btn-primary">Guardar</button>
        </div>
      </form>
    </PantallaCtx.Provider>
  );
}
