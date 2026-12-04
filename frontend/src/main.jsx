import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, NavLink, useNavigate } from 'react-router-dom';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import './styles.css';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Registro from './pages/Registro';
import { Tiendas, TiendaForm, Auditoria } from './pages/admin';
import Inicio from './pages/Inicio';
import { Clientes, ClienteFicha } from './pages/clientes';
import { Catalogo, ProductoForm } from './pages/catalogo';
import Venta from './pages/Venta';
import { CompraDetalle, Compras } from './pages/compras';
import { Corte, EstadosCuenta, EstadoCuentaDetalle } from './pages/estados';
import { RegistrarPago, Pagos, PagoDetalle } from './pages/pagos';
import { MiResumen, MisEstados, MiEstado, MisCompras, MiCompra, MisPagos, MiPago, MiSimulador } from './pages/cliente';
import CambiarPassword from './pages/CambiarPassword';
import { AuthProvider, useAuth, INICIO } from './auth';

const MENU = {
  ADMIN_SISTEMA: [['Plataforma', [['/admin/tiendas', 'Tiendas'], ['/admin/tiendas/nueva', 'Nueva tienda'], ['/admin/auditoria', 'Auditoría']]]],
  ADMIN_NEGOCIO: [
    ['Operación', [['/negocio', 'Inicio'], ['/negocio/venta', 'Venta al crédito'], ['/negocio/corte', 'Corte del ciclo'], ['/negocio/pago', 'Registrar pago']]],
    ['Gestión', [['/negocio/clientes', 'Clientes'], ['/negocio/catalogo', 'Catálogo'], ['/negocio/compras', 'Compras'], ['/negocio/estados', 'Estados de cuenta'], ['/negocio/pagos', 'Pagos'], ['/negocio/auditoria', 'Auditoría']]],
  ],
  CLIENTE: [['Mi crédito', [['/mi', 'Mi cuenta'], ['/mi/estados', 'Estados de cuenta'], ['/mi/compras', 'Mis compras'], ['/mi/pagos', 'Mis pagos'], ['/mi/simular', 'Simular compra']]]],
};
const EXACTOS = new Set(['/negocio', '/mi', '/admin/tiendas']);
const ROL_TEXTO = { ADMIN_SISTEMA: 'Administrador del sistema', ADMIN_NEGOCIO: 'Administrador del negocio', CLIENTE: 'Cliente (solo lectura)' };
const ROL_PILL = {
  ADMIN_SISTEMA: ['Admin del sistema', 'rp-admin'],
  ADMIN_NEGOCIO: ['Comerciante', 'rp-negocio'],
  CLIENTE: ['Cliente · Solo lectura', 'rp-cliente'],
};

function Layout({ children }) {
  const { usuario, salir } = useAuth();
  const nav = useNavigate();
  const [pillTexto, pillClase] = ROL_PILL[usuario.rol] || [usuario.rol, ''];
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><div className="logo">F</div>FiaMe</div>
        <div className={`role-pill ${pillClase}`}>{pillTexto}</div>
        <nav className="nav">
          {MENU[usuario.rol].map(([grupo, items]) => (
            <div key={grupo}>
              <div className="grupo">{grupo}</div>
              {items.map(([to, t]) => <NavLink key={to} to={to} end={EXACTOS.has(to)}>{t}</NavLink>)}
            </div>
          ))}
        </nav>
        <div className="pie">
          <div><b>{usuario.username}</b></div>
          <div>{ROL_TEXTO[usuario.rol]}</div>
          {usuario.tienda && <div>{usuario.tienda}</div>}
          <NavLink to="/password" style={{ color: '#cfe3e8', display: 'block', marginTop: 8 }}>Cambiar contraseña</NavLink>
          <button className="btn-light btn-sm" onClick={() => { salir(); nav('/login'); }}>Cerrar sesión</button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}

function Privada({ rol, children }) {
  const { usuario } = useAuth();
  if (!usuario) return <Navigate to="/login" replace />;
  if (rol && usuario.rol !== rol) return <Navigate to={INICIO[usuario.rol]} replace />;
  return <Layout>{children}</Layout>;
}

function App() {
  const { usuario } = useAuth();
  const A = (el) => <Privada rol="ADMIN_SISTEMA">{el}</Privada>;
  const N = (el) => <Privada rol="ADMIN_NEGOCIO">{el}</Privada>;
  const C = (el) => <Privada rol="CLIENTE">{el}</Privada>;
  return (
    <Routes>
      <Route path="/" element={usuario ? <Navigate to={INICIO[usuario.rol]} replace /> : <Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/login/admin" element={<Navigate to="/login" replace />} />
      <Route path="/registro" element={<Registro />} />
      <Route path="/password" element={<Privada><CambiarPassword /></Privada>} />
      <Route path="/admin/tiendas" element={A(<Tiendas />)} />
      <Route path="/admin/tiendas/nueva" element={A(<TiendaForm />)} />
      <Route path="/admin/tiendas/:id" element={A(<TiendaForm />)} />
      <Route path="/admin/auditoria" element={A(<Auditoria admin />)} />
      <Route path="/negocio" element={N(<Inicio />)} />
      <Route path="/negocio/clientes" element={N(<Clientes />)} />
      <Route path="/negocio/clientes/nuevo" element={N(<ClienteFicha />)} />
      <Route path="/negocio/clientes/:id" element={N(<ClienteFicha />)} />
      <Route path="/negocio/catalogo" element={N(<Catalogo />)} />
      <Route path="/negocio/catalogo/nuevo" element={N(<ProductoForm />)} />
      <Route path="/negocio/catalogo/:id" element={N(<ProductoForm />)} />
      <Route path="/negocio/venta" element={N(<Venta />)} />
      <Route path="/negocio/compras" element={N(<Compras />)} />
      <Route path="/negocio/compras/:id" element={N(<CompraDetalle />)} />
      <Route path="/negocio/corte" element={N(<Corte />)} />
      <Route path="/negocio/estados" element={N(<EstadosCuenta />)} />
      <Route path="/negocio/estados/:id" element={N(<EstadoCuentaDetalle />)} />
      <Route path="/negocio/pago" element={N(<RegistrarPago />)} />
      <Route path="/negocio/pagos" element={N(<Pagos />)} />
      <Route path="/negocio/pagos/:id" element={N(<PagoDetalle />)} />
      <Route path="/negocio/auditoria" element={N(<Auditoria />)} />
      <Route path="/mi" element={C(<MiResumen />)} />
      <Route path="/mi/estados" element={C(<MisEstados />)} />
      <Route path="/mi/estados/:id" element={C(<MiEstado />)} />
      <Route path="/mi/compras" element={C(<MisCompras />)} />
      <Route path="/mi/compras/:id" element={C(<MiCompra />)} />
      <Route path="/mi/pagos" element={C(<MisPagos />)} />
      <Route path="/mi/pagos/:id" element={C(<MiPago />)} />
      <Route path="/mi/simular" element={C(<MiSimulador />)} />
      <Route path="*" element={<Navigate to={usuario ? INICIO[usuario.rol] : '/login'} replace />} />
    </Routes>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
