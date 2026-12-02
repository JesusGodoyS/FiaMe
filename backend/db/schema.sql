-- =====================================================================
-- FiaMe - Modelo de base de datos (PostgreSQL 16)
-- SI642 Finanzas e Ingeniería Económica - UPC 2026-20 - Grupo 6
-- Convenciones: montos NUMERIC(10,2); tasas NUMERIC(10,7) como fracción
-- (0.3600000 = 36 %); baja lógica con columna "activo"; multi-tienda con
-- discriminador tienda_id.
-- =====================================================================

DROP TABLE IF EXISTS auditoria, pago_detalle, pago, cronograma_cuotas, estado_cuenta,
  detalle_compra, compra, producto, cuenta_credito, cliente, usuario, tienda CASCADE;

-- 1. Tienda (alta/baja por el administrador del sistema)
CREATE TABLE tienda (
  id               SERIAL PRIMARY KEY,
  ruc              VARCHAR(11)  NOT NULL UNIQUE CHECK (ruc ~ '^(10|15|17|20)[0-9]{9}$'),
  razon_social     VARCHAR(150) NOT NULL,
  nombre_comercial VARCHAR(100) NOT NULL,
  giro_negocio     VARCHAR(60)  NOT NULL,
  direccion        VARCHAR(200) NOT NULL,
  telefono         VARCHAR(15),
  correo           VARCHAR(100),
  activo           BOOLEAN      NOT NULL DEFAULT TRUE,
  fecha_alta       TIMESTAMP    NOT NULL DEFAULT now(),
  fecha_baja       TIMESTAMP,
  motivo_baja      VARCHAR(200)
);

-- 2. Usuario (login + RBAC)
CREATE TABLE usuario (
  id             SERIAL PRIMARY KEY,
  tienda_id      INT REFERENCES tienda(id),
  username       VARCHAR(40) NOT NULL UNIQUE,
  password_hash  VARCHAR(72) NOT NULL,
  rol            VARCHAR(20) NOT NULL CHECK (rol IN ('ADMIN_SISTEMA','ADMIN_NEGOCIO','CLIENTE')),
  activo         BOOLEAN     NOT NULL DEFAULT TRUE,
  fecha_creacion TIMESTAMP   NOT NULL DEFAULT now(),
  CONSTRAINT ck_usuario_tienda CHECK ((rol = 'ADMIN_NEGOCIO') = (tienda_id IS NOT NULL))
);

-- 3. Cliente (datos generales; único por tienda)
CREATE TABLE cliente (
  id                   SERIAL PRIMARY KEY,
  tienda_id            INT NOT NULL REFERENCES tienda(id),
  usuario_id           INT REFERENCES usuario(id),
  dni                  VARCHAR(8)   NOT NULL CHECK (dni ~ '^[0-9]{8}$'),
  nombres              VARCHAR(80)  NOT NULL,
  apellidos            VARCHAR(80)  NOT NULL,
  direccion            VARCHAR(200),
  telefono             VARCHAR(15),
  correo               VARCHAR(100),
  consentimiento_datos BOOLEAN NOT NULL DEFAULT FALSE CHECK (consentimiento_datos),
  fecha_registro       DATE    NOT NULL DEFAULT CURRENT_DATE,
  activo               BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_cliente_dni UNIQUE (tienda_id, dni),
  CONSTRAINT uq_cliente_usuario UNIQUE (tienda_id, usuario_id)
);

-- 4. Cuenta_Credito (condiciones de crédito pactadas, 1:1 con cliente)
CREATE TABLE cuenta_credito (
  id                  SERIAL PRIMARY KEY,
  cliente_id          INT NOT NULL UNIQUE REFERENCES cliente(id),
  moneda              VARCHAR(3)    NOT NULL CHECK (moneda IN ('PEN','USD')),
  limite_credito      NUMERIC(10,2) NOT NULL CHECK (limite_credito >= 0),
  max_meses           INT           NOT NULL CHECK (max_meses BETWEEN 1 AND 36),
  tipo_tasa           VARCHAR(10)   NOT NULL CHECK (tipo_tasa IN ('NOMINAL','EFECTIVA')),
  tasa_interes        NUMERIC(10,7) NOT NULL CHECK (tasa_interes > 0),
  cap_dias            INT CHECK (cap_dias BETWEEN 1 AND 360),
  tipo_tasa_mora      VARCHAR(10)   NOT NULL CHECK (tipo_tasa_mora IN ('NOMINAL','EFECTIVA')),
  tasa_mora           NUMERIC(10,7) NOT NULL CHECK (tasa_mora > 0),
  cap_dias_mora       INT CHECK (cap_dias_mora BETWEEN 1 AND 360),
  dia_corte           INT  NOT NULL CHECK (dia_corte BETWEEN 1 AND 28),
  hora_corte          TIME NOT NULL DEFAULT '23:59',
  dia_pago            INT  NOT NULL CHECK (dia_pago BETWEEN 1 AND 28),
  estado              VARCHAR(20) NOT NULL DEFAULT 'ACTIVA' CHECK (estado IN ('ACTIVA','BLOQUEADA')),
  fecha_actualizacion TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT ck_cap_nominal CHECK ((tipo_tasa = 'EFECTIVA') OR cap_dias IS NOT NULL),
  CONSTRAINT ck_cap_mora_nominal CHECK ((tipo_tasa_mora = 'EFECTIVA') OR cap_dias_mora IS NOT NULL),
  CONSTRAINT ck_dias_distintos CHECK (dia_corte <> dia_pago)
);

-- 5. Producto / servicio (sin stock ni impuestos)
CREATE TABLE producto (
  id                 SERIAL PRIMARY KEY,
  tienda_id          INT NOT NULL REFERENCES tienda(id),
  codigo             VARCHAR(20)  NOT NULL,
  descripcion        VARCHAR(120) NOT NULL,
  marca              VARCHAR(60),
  unidad_medida      VARCHAR(20)  NOT NULL CHECK (unidad_medida IN ('UND','KG','LT','PAQ','CAJA','SERVICIO')),
  proveedor          VARCHAR(100),
  imagen_url         VARCHAR(255),
  precio_contado     NUMERIC(10,2) NOT NULL CHECK (precio_contado > 0),
  precio_credito     NUMERIC(10,2) NOT NULL,
  permite_fin_de_mes BOOLEAN NOT NULL,
  permite_cuotas     BOOLEAN NOT NULL,
  activo             BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_producto_codigo UNIQUE (tienda_id, codigo),
  CONSTRAINT ck_precio_credito CHECK (precio_credito >= precio_contado),
  CONSTRAINT ck_modalidad CHECK (permite_fin_de_mes OR permite_cuotas)
);

-- 6. Compra (cabecera; CONGELA las condiciones pactadas al momento de la compra)
CREATE TABLE compra (
  id                   SERIAL PRIMARY KEY,
  cuenta_credito_id    INT NOT NULL REFERENCES cuenta_credito(id),
  registrado_por       INT NOT NULL REFERENCES usuario(id),
  fecha_hora           TIMESTAMP     NOT NULL,
  modalidad            VARCHAR(20)   NOT NULL CHECK (modalidad IN ('FIN_DE_MES','CUOTAS')),
  n_cuotas             INT           NOT NULL CHECK (n_cuotas >= 1),
  monto_financiado     NUMERIC(10,2) NOT NULL CHECK (monto_financiado > 0),
  -- condiciones congeladas (inmutabilidad histórica)
  moneda               VARCHAR(3)    NOT NULL,
  tipo_tasa            VARCHAR(10)   NOT NULL,
  tasa_interes         NUMERIC(10,7) NOT NULL,
  cap_dias             INT,
  tipo_tasa_mora       VARCHAR(10)   NOT NULL,
  tasa_mora            NUMERIC(10,7) NOT NULL,
  cap_dias_mora        INT,
  tea_aplicada         NUMERIC(10,7) NOT NULL,
  tem_aplicada         NUMERIC(10,7) NOT NULL,
  tea_mora_aplicada    NUMERIC(10,7) NOT NULL,
  -- ciclo y período de gracia
  fecha_pago_ref       DATE          NOT NULL,
  dias_gracia          INT           NOT NULL DEFAULT 0 CHECK (dias_gracia >= 0),
  capital_capitalizado NUMERIC(10,2) NOT NULL,
  estado               VARCHAR(20)   NOT NULL DEFAULT 'VIGENTE' CHECK (estado IN ('VIGENTE','CANCELADA')),
  CONSTRAINT ck_fin_mes_una_cuota CHECK (modalidad = 'CUOTAS' OR n_cuotas = 1)
);

-- 7. Detalle_Compra (precio congelado por ítem)
CREATE TABLE detalle_compra (
  id              SERIAL PRIMARY KEY,
  compra_id       INT NOT NULL REFERENCES compra(id),
  producto_id     INT NOT NULL REFERENCES producto(id),
  cantidad        INT           NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(10,2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal        NUMERIC(10,2) NOT NULL CHECK (subtotal >= 0)
);

-- 8. Estado_Cuenta (listado de pago generado en la fecha de corte)
CREATE TABLE estado_cuenta (
  id                  SERIAL PRIMARY KEY,
  cuenta_credito_id   INT NOT NULL REFERENCES cuenta_credito(id),
  fecha_corte         DATE NOT NULL,
  fecha_pago_esperada DATE NOT NULL,
  total_capital       NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_interes       NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_vencido       NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_mora          NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_exigible      NUMERIC(10,2) NOT NULL CHECK (total_exigible >= 0),
  estado              VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','PAGADO')),
  fecha_emision       TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT uq_ec_corte UNIQUE (cuenta_credito_id, fecha_corte)
);

-- 9. Cronograma_Cuotas (cuotas del método francés; fin de mes = 1 cuota)
CREATE TABLE cronograma_cuotas (
  id                SERIAL PRIMARY KEY,
  compra_id         INT NOT NULL REFERENCES compra(id),
  estado_cuenta_id  INT REFERENCES estado_cuenta(id),
  numero_cuota      INT           NOT NULL CHECK (numero_cuota >= 1),
  fecha_vencimiento DATE          NOT NULL,
  dias_interes      INT           NOT NULL DEFAULT 0,
  saldo_inicial     NUMERIC(10,2) NOT NULL CHECK (saldo_inicial >= 0),
  interes           NUMERIC(10,2) NOT NULL CHECK (interes >= 0),
  amortizacion      NUMERIC(10,2) NOT NULL CHECK (amortizacion >= 0),
  cuota_mensual     NUMERIC(10,2) NOT NULL CHECK (cuota_mensual >= 0),
  saldo_final       NUMERIC(10,2) NOT NULL CHECK (saldo_final >= 0),
  estado            VARCHAR(20)   NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE','PAGADA')),
  CONSTRAINT uq_cuota UNIQUE (compra_id, numero_cuota)
);

-- 10. Pago (cabecera; sin pagos parciales)
CREATE TABLE pago (
  id                 SERIAL PRIMARY KEY,
  cuenta_credito_id  INT NOT NULL REFERENCES cuenta_credito(id),
  registrado_por     INT NOT NULL REFERENCES usuario(id),
  fecha_pago_real    DATE          NOT NULL,
  dias_mora          INT           NOT NULL DEFAULT 0 CHECK (dias_mora >= 0),
  mora_pagada        NUMERIC(10,2) NOT NULL CHECK (mora_pagada >= 0),
  interes_pagado     NUMERIC(10,2) NOT NULL CHECK (interes_pagado >= 0),
  capital_pagado     NUMERIC(10,2) NOT NULL CHECK (capital_pagado >= 0),
  monto_total_pagado NUMERIC(10,2) NOT NULL CHECK (monto_total_pagado > 0),
  medio_pago         VARCHAR(20) CHECK (medio_pago IN ('EFECTIVO','YAPE','PLIN','TRANSFERENCIA')),
  numero_operacion   VARCHAR(30),
  fecha_registro     TIMESTAMP NOT NULL DEFAULT now(),
  CONSTRAINT ck_pago_suma CHECK (monto_total_pagado = mora_pagada + interes_pagado + capital_pagado)
);

-- 11. Pago_Detalle (imputación por prelación de cada cuota: mora -> interés -> capital)
CREATE TABLE pago_detalle (
  id        SERIAL PRIMARY KEY,
  pago_id   INT NOT NULL REFERENCES pago(id),
  cuota_id  INT NOT NULL REFERENCES cronograma_cuotas(id),
  dias_mora INT           NOT NULL CHECK (dias_mora >= 0),
  mora      NUMERIC(10,2) NOT NULL CHECK (mora >= 0),
  interes   NUMERIC(10,2) NOT NULL CHECK (interes >= 0),
  capital   NUMERIC(10,2) NOT NULL CHECK (capital >= 0),
  CONSTRAINT uq_pago_cuota UNIQUE (cuota_id)
);

-- 12. Auditoria (registro de todas las operaciones)
CREATE TABLE auditoria (
  id         SERIAL PRIMARY KEY,
  usuario_id INT REFERENCES usuario(id),
  tienda_id  INT REFERENCES tienda(id),
  accion     VARCHAR(40) NOT NULL,
  entidad    VARCHAR(40) NOT NULL,
  entidad_id INT,
  detalle    JSONB,
  fecha      TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX ix_compra_cuenta ON compra(cuenta_credito_id, fecha_hora);
CREATE INDEX ix_cuota_compra ON cronograma_cuotas(compra_id, estado, fecha_vencimiento);
CREATE INDEX ix_ec_cuenta ON estado_cuenta(cuenta_credito_id);
CREATE INDEX ix_auditoria_tienda ON auditoria(tienda_id, fecha);
