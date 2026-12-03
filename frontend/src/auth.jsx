import { createContext, useContext, useState } from 'react';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const INICIO = { ADMIN_SISTEMA: '/admin/tiendas', ADMIN_NEGOCIO: '/negocio', CLIENTE: '/mi' };

function leerSesion() {
  try { return JSON.parse(sessionStorage.getItem('fiame_usuario') || 'null'); } catch { return null; }
}

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(leerSesion);
  const entrar = (token, u) => {
    try {
      sessionStorage.removeItem('fiame_tienda');
      sessionStorage.setItem('fiame_token', token);
      sessionStorage.setItem('fiame_usuario', JSON.stringify(u));
    } catch { /* sin almacenamiento */ }
    setUsuario(u);
  };
  const salir = () => { try { sessionStorage.clear(); } catch { /* sin almacenamiento */ } setUsuario(null); };
  return <AuthCtx.Provider value={{ usuario, entrar, salir }}>{children}</AuthCtx.Provider>;
}
