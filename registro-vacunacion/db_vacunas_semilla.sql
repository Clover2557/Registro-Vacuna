-- ============================================================
--  db_vacunas - Datos de catalogo (semilla)
--  Requiere que db_vacunas.sql ya haya creado las tablas.
--  Importar con: mysql db_vacunas < db_vacunas_semilla.sql
-- ============================================================

USE db_vacunas;

-- ============================================================
-- Semilla de catalogos (idempotente)
-- Los datos replican public/js/datos.js del prototipo.
-- ============================================================

INSERT INTO ubicaciones (estado, municipio, parroquia) VALUES
    ('Guárico', 'Juan Germán Roscio', 'San Juan de los Morros'),
    ('Guárico', 'Francisco de Miranda', 'Calabozo'),
    ('Guárico', 'Leonardo Infante', 'Valle de la Pascua'),
    ('Guárico', 'Pedro Zaraza', 'Zaraza'),
    ('Guárico', 'José Tadeo Monagas', 'Altagracia de Orituco'),
    ('Guárico', 'Las Mercedes', 'Las Mercedes del Llano'),
    ('Guárico', 'Julián Mellado', 'El Sombrero'),
    ('Guárico', 'José Félix Ribas', 'Tucupido'),
    ('Guárico', 'Chaguaramas', 'Chaguaramas'),
    ('Guárico', 'Ortiz', 'Cazorla'),
    ('Guárico', 'Santa María de Ipire', 'Santa María de Ipire')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-san-juan', 'Hospital Central de San Juan de los Morros', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Juan Germán Roscio' AND parroquia = 'San Juan de los Morros'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-calabozo', 'Hospital Dr. Francisco Antonio Rísquez', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Francisco de Miranda' AND parroquia = 'Calabozo'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-valle-pascua', 'Ambulatorio Urbano Valle de la Pascua', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Leonardo Infante' AND parroquia = 'Valle de la Pascua'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-zaraza', 'Ambulatorio Urbano Zaraza', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Pedro Zaraza' AND parroquia = 'Zaraza'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-altagracia', 'Hospital Dr. José Francisco Torrealba', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'José Tadeo Monagas' AND parroquia = 'Altagracia de Orituco'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-las-mercedes', 'Ambulatorio Rural Las Mercedes del Llano', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Las Mercedes' AND parroquia = 'Las Mercedes del Llano'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-el-sombrero', 'Ambulatorio Urbano El Sombrero', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Julián Mellado' AND parroquia = 'El Sombrero'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-tucupido', 'Ambulatorio Urbano Tucupido', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'José Félix Ribas' AND parroquia = 'Tucupido'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-chaguaramas', 'Ambulatorio Rural Chaguaramas', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Chaguaramas' AND parroquia = 'Chaguaramas'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-cazorla', 'Ambulatorio Rural Cazorla', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Ortiz' AND parroquia = 'Cazorla'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-santa-maria', 'Ambulatorio Rural Santa María de Ipire', id
  FROM ubicaciones WHERE estado = 'Guárico' AND municipio = 'Santa María de Ipire' AND parroquia = 'Santa María de Ipire'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO vacunas (codigo, nombre, esquema, dosis_requeridas) VALUES
    ('bcg', 'BCG (antituberculosa)', 'recién nacido · dosis única', 1),
    ('hepb', 'Hepatitis B', 'recién nacido · dosis única (o serie de 3 dosis)', 4),
    ('penta', 'Pentavalente (DPT + Hib + HB)', '2, 4 y 6 meses', 4),
    ('polio', 'Antipoliomielítica (Sabin)', '2, 4 y 6 meses · refuerzos a los 18 meses y 4–6 años', 5),
    ('srp', 'SRP (sarampión, rubéola, parotiditis)', '12 meses · refuerzo a los 4–6 años', 2)
ON DUPLICATE KEY UPDATE
    nombre = VALUES(nombre),
    esquema = VALUES(esquema),
    dosis_requeridas = VALUES(dosis_requeridas);

INSERT INTO vacunas_dosis (id_vacuna, etiqueta, orden)
SELECT v.id, d.etiqueta, d.orden
  FROM vacunas v
  JOIN (
      SELECT 'bcg' AS codigo, 'Dosis única' AS etiqueta, 1 AS orden
      UNION ALL SELECT 'hepb', 'Dosis única (recién nacido)', 1
      UNION ALL SELECT 'hepb', '1.ª dosis', 2
      UNION ALL SELECT 'hepb', '2.ª dosis', 3
      UNION ALL SELECT 'hepb', '3.ª dosis', 4
      UNION ALL SELECT 'penta', '1.ª dosis', 1
      UNION ALL SELECT 'penta', '2.ª dosis', 2
      UNION ALL SELECT 'penta', '3.ª dosis', 3
      UNION ALL SELECT 'penta', 'Refuerzo', 4
      UNION ALL SELECT 'polio', '1.ª dosis', 1
      UNION ALL SELECT 'polio', '2.ª dosis', 2
      UNION ALL SELECT 'polio', '3.ª dosis', 3
      UNION ALL SELECT 'polio', '1.er refuerzo', 4
      UNION ALL SELECT 'polio', '2.º refuerzo', 5
      UNION ALL SELECT 'srp', '1.ª dosis', 1
      UNION ALL SELECT 'srp', 'Refuerzo', 2
  ) d ON d.codigo = v.codigo
ON DUPLICATE KEY UPDATE orden = VALUES(orden);

-- ------------------------------------------------------------
-- Catalogos adicionales (ejemplo multi-estado)
-- ------------------------------------------------------------
INSERT INTO ubicaciones (estado, municipio, parroquia) VALUES
    ('Carabobo', 'Valencia', 'Valencia'),
    ('Carabobo', 'Naguanagua', 'Naguanagua'),
    ('Zulia', 'Maracaibo', 'Maracaibo'),
    ('Zulia', 'Cabimas', 'Cabimas'),
    ('Miranda', 'Guaicaipuro', 'Los Teques'),
    ('Miranda', 'Plaza', 'Guarenas'),
    ('Lara', 'Iribarren', 'Barquisimeto'),
    ('Lara', 'Palavecino', 'Cabudare'),
    ('Bolívar', 'Heres', 'Ciudad Bolívar'),
    ('Bolívar', 'Caroní', 'Puerto Ordaz')
ON DUPLICATE KEY UPDATE id = id;

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-valencia', 'Hospital Central de Valencia', id
  FROM ubicaciones WHERE estado = 'Carabobo' AND municipio = 'Valencia' AND parroquia = 'Valencia'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-naguanagua', 'Ambulatorio Urbano Naguanagua', id
  FROM ubicaciones WHERE estado = 'Carabobo' AND municipio = 'Naguanagua' AND parroquia = 'Naguanagua'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-maracaibo', 'Hospital Universitario de Maracaibo', id
  FROM ubicaciones WHERE estado = 'Zulia' AND municipio = 'Maracaibo' AND parroquia = 'Maracaibo'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-cabimas', 'Ambulatorio Urbano Cabimas', id
  FROM ubicaciones WHERE estado = 'Zulia' AND municipio = 'Cabimas' AND parroquia = 'Cabimas'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-los-teques', 'Hospital General de Los Teques', id
  FROM ubicaciones WHERE estado = 'Miranda' AND municipio = 'Guaicaipuro' AND parroquia = 'Los Teques'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-guarenas', 'Ambulatorio Urbano Guarenas', id
  FROM ubicaciones WHERE estado = 'Miranda' AND municipio = 'Plaza' AND parroquia = 'Guarenas'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-barquisimeto', 'Hospital Central de Barquisimeto', id
  FROM ubicaciones WHERE estado = 'Lara' AND municipio = 'Iribarren' AND parroquia = 'Barquisimeto'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-cabudare', 'Ambulatorio Rural Cabudare', id
  FROM ubicaciones WHERE estado = 'Lara' AND municipio = 'Palavecino' AND parroquia = 'Cabudare'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'hospital-ciudad-bolivar', 'Hospital Ruiz y Páez', id
  FROM ubicaciones WHERE estado = 'Bolívar' AND municipio = 'Heres' AND parroquia = 'Ciudad Bolívar'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

INSERT INTO centros (codigo, nombre, id_ubicacion)
SELECT 'ambulatorio-puerto-ordaz', 'Ambulatorio Urbano Puerto Ordaz', id
  FROM ubicaciones WHERE estado = 'Bolívar' AND municipio = 'Caroní' AND parroquia = 'Puerto Ordaz'
ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), id_ubicacion = VALUES(id_ubicacion);

-- ------------------------------------------------------------
-- Vacunas adicionales (PAI / distribucion nacional, referencia)
-- ------------------------------------------------------------
INSERT INTO vacunas (codigo, nombre, esquema, dosis_requeridas) VALUES
    ('rota', 'Rotavirus', '2 y 4 meses', 2),
    ('neumo', 'Neumococo conjugado (PCV)', '2, 4 meses y refuerzo 12 meses', 3),
    ('ipv', 'Polio inactivada (IPV)', '2 y 4 meses', 2),
    ('influenza', 'Influenza estacional', 'anual (según grupo de riesgo/edad)', 1),
    ('fa', 'Fiebre Amarilla', '12 meses · refuerzo según esquema', 2),
    ('varicela', 'Varicela', '12 meses · refuerzo 4–6 años', 2),
    ('hepa', 'Hepatitis A', '12–23 meses', 1),
    ('td', 'Toxoide diftérico-tetánico (Td)', 'refuerzo cada 10 años / según esquema', 4),
    ('vph', 'VPH (Virus del Papiloma Humano)', '9–14 años (esquema según norma)', 2),
    ('covid19', 'COVID-19', 'esquema primario y refuerzos según norma', 4)
ON DUPLICATE KEY UPDATE
    nombre = VALUES(nombre),
    esquema = VALUES(esquema),
    dosis_requeridas = VALUES(dosis_requeridas);

INSERT INTO vacunas_dosis (id_vacuna, etiqueta, orden)
SELECT v.id, d.etiqueta, d.orden
  FROM vacunas v
  JOIN (
      SELECT 'rota' AS codigo, '1.ª dosis' AS etiqueta, 1 AS orden
      UNION ALL SELECT 'rota', '2.ª dosis', 2
      UNION ALL SELECT 'neumo', '1.ª dosis', 1
      UNION ALL SELECT 'neumo', '2.ª dosis', 2
      UNION ALL SELECT 'neumo', 'Refuerzo', 3
      UNION ALL SELECT 'ipv', '1.ª dosis', 1
      UNION ALL SELECT 'ipv', '2.ª dosis', 2
      UNION ALL SELECT 'influenza', 'Dosis anual', 1
      UNION ALL SELECT 'fa', '1.ª dosis', 1
      UNION ALL SELECT 'fa', 'Refuerzo', 2
      UNION ALL SELECT 'varicela', '1.ª dosis', 1
      UNION ALL SELECT 'varicela', 'Refuerzo', 2
      UNION ALL SELECT 'hepa', 'Dosis única', 1
      UNION ALL SELECT 'td', '1.ª dosis', 1
      UNION ALL SELECT 'td', '2.ª dosis', 2
      UNION ALL SELECT 'td', '3.ª dosis', 3
      UNION ALL SELECT 'td', 'Refuerzo', 4
      UNION ALL SELECT 'vph', '1.ª dosis', 1
      UNION ALL SELECT 'vph', '2.ª dosis', 2
      UNION ALL SELECT 'covid19', '1.ª dosis', 1
      UNION ALL SELECT 'covid19', '2.ª dosis', 2
      UNION ALL SELECT 'covid19', '1.er refuerzo', 3
      UNION ALL SELECT 'covid19', '2.º refuerzo', 4
  ) d ON d.codigo = v.codigo
ON DUPLICATE KEY UPDATE orden = VALUES(orden);
