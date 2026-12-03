import { useState, createContext, useContext } from 'react';
import { AYUDA, ayuda } from '../ayuda';

/** Pantalla actual (para que cada campo tome su texto de ayuda). */
export const PantallaCtx = createContext('login');

/** Ícono ⓘ con tooltip (al pasar el mouse, al enfocarlo con el teclado o al tocarlo). */
export function Tip({ texto, abajo = false, abierto = false, lado = null }) {
  if (!texto) return null;
  const dir = lado || (abajo ? 'abajo' : 'arriba');
  return (
    <span className={`tip lado-${dir}${abierto ? ' open' : ''}`} tabIndex={0} role="img" aria-label={`Ayuda: ${texto}`} data-ayuda>
      i
      <span className="bubble" role="tooltip">{texto}</span>
    </span>
  );
}

/**
 * Campo de formulario con ayuda contextual obligatoria:
 *  - ⓘ junto a la etiqueta (tooltip),
 *  - texto breve de ayuda siempre visible debajo del campo,
 *  - mensaje de error de validación.
 */
export function Field({ id, label, requerido, error, children, ayudaTexto, sinTextoBajo = false, className = '', tipAbierto = false, tipLado = null }) {
  const pantalla = useContext(PantallaCtx);
  const texto = ayudaTexto ?? ayuda(pantalla, id);
  return (
    <div className={`field ${error ? 'invalid' : ''} ${className}`} data-campo={id}>
      <label htmlFor={id}>
        {label}{requerido && <span className="req">*</span>}
        <Tip texto={texto} abierto={tipAbierto} lado={tipLado} />
      </label>
      {children}
      {!sinTextoBajo && texto && <span className="help-text" id={`${id}-ayuda`}>{texto}</span>}
      {error && <span className="error-text" role="alert">{error}</span>}
    </div>
  );
}

/** Etiqueta de dato de solo lectura con su ayuda. */
export function Dato({ id, label, valor, grande = false }) {
  const pantalla = useContext(PantallaCtx);
  return (
    <div className="kpi">
      <div className="k">{label}<Tip texto={ayuda(pantalla, id)} /></div>
      <div className="v" style={grande ? {} : { fontSize: 20 }}>{valor}</div>
    </div>
  );
}

/** Encabezado de columna con ayuda. */
export function Th({ id, children, num = false }) {
  const pantalla = useContext(PantallaCtx);
  const t = ayuda(pantalla, id);
  return <th className={num ? 'num' : ''}><span className="thw">{children}{t && <Tip texto={t} abajo />}</span></th>;
}

export function Modal({ titulo, children, onClose }) {
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-label={titulo}>
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

/** Botón "?" de la barra superior: ayuda completa de la pantalla. */
export function BotonAyuda() {
  const pantalla = useContext(PantallaCtx);
  const [abierto, setAbierto] = useState(false);
  const a = AYUDA[pantalla];
  if (!a) return null;
  return (
    <>
      <button type="button" className="btn-help" title="Ayuda de esta pantalla" aria-label="Ayuda de esta pantalla" onClick={() => setAbierto(true)}>?</button>
      {abierto && (
        <div className="overlay" style={{ placeItems: 'stretch end', padding: 0 }} onMouseDown={(e) => e.target === e.currentTarget && setAbierto(false)}>
          <aside className="drawer" aria-label="Ayuda de la pantalla">
            <div className="row" style={{ flexWrap: 'nowrap' }}><h2 style={{ margin: 0, fontSize: 16 }}>Ayuda · {a.titulo}</h2><span className="spacer" /><button className="btn-light btn-sm" onClick={() => setAbierto(false)}>Cerrar</button></div>
            <p className="muted">{a.descripcion}</p>
            <dl>{Object.entries(a.campos).map(([k, v]) => (<div key={k}><dt>{ETIQUETAS[k] || k}</dt><dd>{v}</dd></div>))}</dl>
          </aside>
        </div>
      )}
    </>
  );
}

/** Título de pantalla con su botón de ayuda. */
export function Encabezado({ titulo, sub, children }) {
  return (
    <div className="top">
      <div><h1>{titulo}</h1>{sub && <p className="sub">{sub}</p>}</div>
      <div className="top-actions">{children}<BotonAyuda /></div>
    </div>
  );
}

export function Alerta({ tipo = 'info', children }) {
  if (!children) return null;
  return <div className={`alert a-${tipo}`} role={tipo === 'bad' ? 'alert' : 'status'}><div style={{ flex: 1, minWidth: 0 }}>{children}</div></div>;
}

export function Badge({ children, tipo = '' }) {
  return <span className={`badge ${tipo}`}>{children}</span>;
}

/** Hook simple para formularios con errores por campo. */
export function useForm(inicial) {
  const [v, setV] = useState(inicial);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState('');
  const set = (k) => (e) => {
    const val = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e;
    setV((o) => ({ ...o, [k]: val }));
    setErrores((o) => ({ ...o, [k]: undefined }));
  };
  const fallo = (e) => {
    setError(e.message);
    if (e.campo) setErrores({ [e.campo]: e.message });
  };
  return { v, setV, set, errores, error, setError, fallo, limpiar: () => { setError(''); setErrores({}); } };
}

const ETIQUETAS = {
  perfil: 'Perfil de acceso', username: 'Usuario', password: 'Contraseña', confirmarPassword: 'Confirmar contraseña', registro: 'Inscribir nuevo comercio', adminLink: 'Administrador de plataforma', sinCuenta: '¿Eres cliente?',
  q: 'Buscar', estado: 'Estado', acciones: 'Acciones', ruc: 'RUC', razonSocial: 'Razón social', nombreComercial: 'Nombre comercial',
  giroNegocio: 'Giro del negocio', direccion: 'Dirección', telefono: 'Teléfono', correo: 'Correo', usuarioAdmin: 'Usuario del administrador del negocio',
  passwordTemporal: 'Contraseña temporal', motivo: 'Motivo', confirmar: 'Confirmación', clientes: 'Clientes', cartera: 'Cartera pendiente',
  enMora: 'Clientes en mora', cobrado: 'Total cobrado', cortes: 'Días de corte', flujoCaja: 'Flujo de caja proyectado', situacion: 'Situación', disponible: 'Disponible',
  dni: 'DNI', nombres: 'Nombres', apellidos: 'Apellidos', consentimientoDatos: 'Consentimiento de datos', usuarioCliente: 'Usuario del cliente',
  passwordCliente: 'Contraseña del cliente', moneda: 'Moneda', limiteCredito: 'Límite de crédito', maxMeses: 'Máximo de meses',
  tipoTasa: 'Tipo de tasa compensatoria', tasaInteres: 'Tasa compensatoria anual', capDias: 'Capitalización', tea: 'TEA equivalente',
  tipoTasaMora: 'Tipo de tasa moratoria', tasaMora: 'Tasa moratoria anual', capDiasMora: 'Capitalización moratoria', teaMora: 'TEA moratoria',
  tcea: 'TCEA / TIR anual', van: 'VAN referencial (COK 15 %)',
  diaCorte: 'Día de corte', horaCorte: 'Hora de corte', diaPago: 'Día de pago', estadoCuenta: 'Estado de la cuenta', utilizado: 'Crédito utilizado',
  reglaBaja: 'Regla de baja', modalidad: 'Modalidad', codigo: 'Código', descripcion: 'Descripción', marca: 'Marca', unidadMedida: 'Unidad de medida',
  proveedor: 'Proveedor', imagenUrl: 'Imagen', precioContado: 'Precio contado', precioCredito: 'Precio lista (crédito)', diferencial: 'Diferencial',
  permiteFinDeMes: 'Permite fin de mes', permiteCuotas: 'Permite cuotas', cliente: 'Cliente', tasa: 'Tasa pactada', fechaHora: 'Fecha y hora',
  producto: 'Producto', cantidad: 'Cantidad', precio: 'Precio crédito', subtotal: 'Subtotal', nCuotas: 'N.º de cuotas', ciclo: 'Ciclo asignado',
  dias: 'Días', resumen: 'Resumen', tem: 'TEM', gracia: 'Días de gracia', capital: 'Capital', saldoInicial: 'Saldo inicial', interes: 'Interés',
  amortizacion: 'Amortización', cuota: 'Cuota', saldoFinal: 'Saldo final', fechaCorte: 'Fecha de corte', alcance: 'Alcance', generar: 'Generar',
  resultado: 'Resultado', total: 'Total', linea: 'Línea de crédito', fechaPago: 'Fecha de pago', prelacion: '¿Cómo se aplica el pago?',
  fecha: 'Fecha', concepto: 'Concepto', tipo: 'Tipo', compra: 'Compra', totalFila: 'Total', mora: 'Mora', fechaLimite: 'Fecha límite',
  atraso: 'Atraso', montoRecibido: 'Monto recibido', medioPago: 'Medio de pago', numeroOperacion: 'N.º de operación', desglose: 'Desglose',
  accion: 'Acción', tienda: 'Tienda', limite: 'Límite', proximoPago: 'Próximo pago', condiciones: 'Condiciones', actual: 'Contraseña actual', nueva: 'Nueva contraseña',
};
