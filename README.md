# FiaMe · Crédito de barrio en cuenta corriente

Aplicación web multi-tienda para que bodegas, panaderías, boticas y otros comercios de barrio
lleven el **crédito directo ("fiado")** de sus clientes: compras a fin de mes o en cuotas,
estados de cuenta en la fecha de corte, mora y pagos con orden de prelación.

Trabajo final de **SI642 Finanzas e Ingeniería Económica** (UPC, ciclo 2026-20, sección 7680, Grupo 6).

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | React 18 + Vite 5 + React Router (SPA responsiva) |
| Backend | Node.js 22 + Express 5 (API REST) |
| Base de datos | PostgreSQL 16 (script `backend/db/schema.sql`) con la librería `pg` |
| Cálculo financiero | `decimal.js` (aritmética decimal exacta, sin punto flotante) |
| Seguridad | Contraseñas con bcrypt, sesión con JWT, control de acceso por rol (RBAC), aislamiento por tienda |
| Pruebas | `node:test` + Supertest (unitarias e integración), Playwright (E2E en Chrome) |
| Despliegue | Docker / Docker Compose; producción en Microsoft Azure (Container Apps + PostgreSQL 16) |

**Aplicación en producción (Azure):** <https://fiame-app.gentleisland-48c585b9.chilecentral.azurecontainerapps.io>

## Estructura

```
fiame/
├── backend/
│   ├── db/schema.sql          Modelo de base de datos (12 tablas, restricciones CHECK/UNIQUE)
│   ├── db/seed.js             Datos de demostración (3 casos de prueba) cargados vía la API
│   ├── db/init.js             Inicialización en despliegue
│   ├── src/finance/motor.js   Motor financiero (Algoritmos 7.1 a 7.7 del informe)
│   ├── src/finance/fechas.js  Días entre fechas, fecha de corte y pago
│   ├── src/services/          ventas.js (7.3), pagos.js (7.4), corte.js (7.5 y 7.6)
│   ├── src/routes/            Endpoints por perfil (admin, productos, clientes, operaciones, mi)
│   └── test/                  motor.test.js (casos 1-3) y api.test.js (reglas de negocio)
├── frontend/src/
│   ├── ayuda.js               Textos de ayuda de TODOS los campos de TODAS las pantallas (166 ayudas)
│   ├── ui/ui.jsx              Campo con ⓘ + tooltip + texto de ayuda; botón "?" por pantalla
│   └── pages/                 Portada SaaS (Landing.jsx), login unificado (Login.jsx) y vistas por perfil
├── e2e/tests/fiame.spec.js    Recorrido completo en el navegador + capturas
├── docs/FiaMe_casos_prueba.xlsx  Verificación en Excel de los 3 casos y evaluación económica
├── docs/capturas/             Capturas reales de la app (usadas en el informe)
├── Dockerfile, docker-compose.yml
└── README.md
```

## Ejecutar en local

### Opción A: Docker (recomendada)

```bash
docker compose up --build
```

Abrir <http://localhost:4000>. La primera vez se crean las tablas y se cargan los datos de demostración.

### Opción B: sin Docker

Requisitos: Node.js 20 o superior y PostgreSQL 14 o superior.

```bash
# 1. Base de datos (una vez)
psql -U postgres -c "CREATE USER fiame WITH PASSWORD 'fiame' CREATEDB;"
psql -U postgres -c "CREATE DATABASE fiame OWNER fiame;"

# 2. Backend: crea las tablas, carga la demo y levanta la API en :4000
cd backend
npm install
npm run seed
npm start

# 3. Frontend (otra terminal): http://localhost:5173
cd frontend
npm install
npm run dev
```

Si la base de datos usa otra conexión, define `DATABASE_URL`, por ejemplo
`DATABASE_URL=postgres://usuario:clave@localhost:5432/fiame npm start`.

Para servir todo desde el puerto 4000: `cd frontend && npm run build`, y luego `npm start` en `backend`.

## Usuarios de demostración

El inicio de sesión (`/login`) es **unificado**: basta ingresar usuario y contraseña, y FiaMe detecta automáticamente el perfil correspondiente.

| Usuario | Contraseña | Perfil | Uso |
|---|---|---|---|
| `admin` | `Admin2026!` | Administrador del sistema | Alta y baja de tiendas y auditoría global |
| `rosa.bodega` | `Rosa2026!` | Administrador del negocio | Bodega Doña Rosa (comercio demostrativo principal) |
| `panaderia.sm` | `Pan2026!` | Administrador del negocio | Panadería San Martín |
| `juan.perez` | `Cliente2026!` | Cliente | Caso 1 (consulta de cuenta y simulador referencial) |
| `carlos.ruiz` | `Cliente2026!` | Cliente | Caso 2 (compra en las dos tiendas) |
| `maria.quispe` | `Cliente2026!` | Cliente | Caso 3 |

## Pruebas

```bash
# Unitarias + integración (requiere PostgreSQL y la base fiame_test)
psql -U postgres -c "CREATE DATABASE fiame_test OWNER fiame;"
cd backend && npm test                 # 20 pruebas (6 unitarias + 14 integración)

# E2E en el navegador (con la app corriendo en :4000 y los datos en modo e2e)
cd backend && npm run seed -- --e2e
cd ../e2e && npm install && npx playwright test     # 10 recorridos, guarda capturas en docs/capturas
```

Resultados verificados al céntimo:

| Caso | Escenario | Resultado |
|---|---|---|
| 1 | S/ 1,000 en 3 cuotas, TNA 36 % cap. mensual, 11 días de gracia; pago 5 días tarde | Capital 1,010.90 · cuota 357.38 · mora 1.53 · pago 358.91 |
| 2 | 1 compra en cuotas + 4 a fin de mes (una después del corte); pago 5 días tarde | Listado 520.62 (34/21/14/7 días) · mora 2.23 · pago 522.85 |
| 3 | TEA 20 %, mora TNA 5 % cap. diaria | TEM 0.0153095 · cuota 345.51 · mora 0.24 · pago 345.75 |

## Despliegue en la nube (Microsoft Azure)

La instancia productiva se ejecuta en **Azure Container Apps** (imagen Docker única desde Azure Container Registry) conectada por SSL a **Azure Database for PostgreSQL 16 (Flexible Server)** en región `chilecentral`:

- **URL pública:** <https://fiame-app.gentleisland-48c585b9.chilecentral.azurecontainerapps.io>
- **Variables requeridas en la nube:** `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET`, `DEMO=true`, `TZ=America/Lima`.
- En el primer arranque, `node db/init.js` crea el esquema relacional y carga los datos demostrativos automáticamente.

## Reglas del enunciado y dónde se implementan

| Regla | Archivo |
|---|---|
| Base 360 / mes 30, tasas de 7 decimales, montos de 2 decimales | `backend/src/finance/motor.js` (constantes y `r2`/`r7`) |
| Conversión nominal o efectiva → TEA, TEM, TED | `motor.js` → `convertirTasas` |
| Validación de tope máximo BCRP parametrizable (Art. 1243 C.C.) | `validar.js` → `validarTopeBcrp`, `config.js`, `routes/clientes.js` |
| Método francés vencido con gracia total capitalizada | `motor.js` → `generarPlanCuotasFrances` |
| Indicadores de rentabilidad (TCEA/TIR, VAN) y flujo de caja proyectado | `motor.js` → `tceaOperacion`, `vanOperacion`, `proyectarFlujoCaja`; `routes/operaciones.js`; `Inicio.jsx`, `Venta.jsx`, `compras.jsx` |
| Fin de mes: corte con fecha y hora, días exactos | `motor.js` → `determinarCiclo`, `calcularVentaCredito` |
| Bloqueo por límite (capital capitalizado) y por mora | `services/ventas.js` |
| Tasa congelada en cada compra | `services/ventas.js` (INSERT en `compra`) y `db/schema.sql` |
| Listado de pago en la fecha de corte, con mora | `services/corte.js` y `motor.js` → `calcularListadoPago` |
| Sin pagos parciales; prelación mora → interés → capital | `services/pagos.js`, `motor.js` → `validarMontoPago`, `imputarPrelacion` |
| Multi-tienda, multimoneda (PEN/USD), auto-registro (`/registro`), login y perfiles | `routes/auth.js`, `middleware/auth.js`, `routes/*.js`, `frontend/src/pages/Registro.jsx` |
| Ayuda en cada campo | `frontend/src/ayuda.js`, `frontend/src/ui/ui.jsx` |
| Registro de operaciones | `backend/src/auditoria.js` (tabla `auditoria`) |
