/* ============================================================
   Registro de Vacunación · SISALUD Guárico
   Lógica de la aplicación: registros, validación y usuarios.
   ============================================================ */
(function () {
  'use strict';

  const DATOS = window.SISALUD_DATOS;
  const S = window.SISALUD;
  const CENTROS = DATOS.CENTROS;
  const VACUNAS = DATOS.VACUNAS;
  const ROLES = DATOS.ROLES;
  const STORAGE_KEY = 'vacunacion_registros_v1';

  const EJEMPLOS_ACTUALIZADOS = new Map([
    ['V-33098765|Camila Torres', 'Camila Andrea Torres Rivas'],
    ['V-32456789|Mateo Rodríguez', 'Mateo José Rodríguez Pérez'],
    ['V-30567891|Valentina Pérez', 'Valentina Sofía Pérez Mendoza'],
    ['V-29876543|Diego Hernández', 'Diego Alejandro Hernández Rojas'],
    ['V-31245876|Sofía Martínez', 'Sofía Valentina Martínez Silva']
  ]);

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  let sesion = null;
  let registros = [];
  let registroPendiente = null;
  let registroDetalle = null;
  let usuarioAprobar = null;
  let accionConfirmar = null;
  let aplicacionesFormulario = [];
  let indiceAplicacionEdicion = -1;
  let vacunaAplicacionSeleccionada = '';
  let esCentro = false;
  let esRevisor = false;
  let esMaster = false;
  let puedeValidar = false;

  /* ── Utilidades ── */
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function normalizar(value) {
    return String(value ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function isoLocal(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function hoyISO() {
    return isoLocal(new Date());
  }

  function isoHaceDias(dias) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - dias);
    return isoLocal(fecha);
  }

  function fmtFecha(iso) {
    const fecha = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(fecha.getTime())) return '—';
    return fecha.toLocaleDateString('es-VE', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function fmtFechaHora(valor) {
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '—';
    return fecha.toLocaleString('es-VE', {
      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  function aniosCumplidos(iso) {
    const nacimiento = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(nacimiento.getTime())) return null;
    const hoy = new Date();
    let anios = hoy.getFullYear() - nacimiento.getFullYear();
    const meses = hoy.getMonth() - nacimiento.getMonth();
    if (meses < 0 || (meses === 0 && hoy.getDate() < nacimiento.getDate())) anios -= 1;
    return anios;
  }

  function textoEdad(iso) {
    const anios = aniosCumplidos(iso);
    if (anios === null) return '—';
    if (anios >= 1) return `${anios} ${anios === 1 ? 'año' : 'años'}`;

    const nacimiento = new Date(`${iso}T00:00:00`);
    const hoy = new Date();
    let meses = (hoy.getFullYear() - nacimiento.getFullYear()) * 12 + (hoy.getMonth() - nacimiento.getMonth());
    if (hoy.getDate() < nacimiento.getDate()) meses -= 1;
    if (meses <= 0) return 'Recién nacido';
    return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  }

  function genId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `reg-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function buscarCentroRegistro(registro) {
    return CENTROS.find((centro) => centro.id === registro.centroId)
      || CENTROS.find((centro) => centro.nombre === registro.centro)
      || null;
  }

  function nombreCentro(id) {
    const centro = S.centroPorId(id);
    return centro ? centro.nombre : '—';
  }

  function separarNombre(nombre) {
    const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length >= 4) {
      return {
        primerNombre: partes[0],
        segundoNombre: partes.slice(1, -2).join(' '),
        primerApellido: partes[partes.length - 2],
        segundoApellido: partes[partes.length - 1]
      };
    }
    if (partes.length === 3) {
      return { primerNombre: partes[0], segundoNombre: '', primerApellido: partes[1], segundoApellido: partes[2] };
    }
    return {
      primerNombre: partes[0] || '',
      segundoNombre: '',
      primerApellido: partes[1] || '',
      segundoApellido: ''
    };
  }

  // Devuelve siempre un arreglo de aplicaciones, aceptando registros viejos
  // que guardaban una sola vacuna en campos planos (vacuna/dosis/lote).
  function aplicacionesDe(registro) {
    const lista = Array.isArray(registro.aplicaciones) && registro.aplicaciones.length
      ? registro.aplicaciones
      : (registro.vacuna || registro.vacunaNombre)
        ? [{
            vacuna: registro.vacuna,
            vacunaNombre: registro.vacunaNombre,
            dosis: registro.dosis,
            lote: registro.lote
          }]
        : [];

    return lista.map((aplicacion) => {
      const vacuna = VACUNAS[aplicacion.vacuna];
      return {
        vacuna: aplicacion.vacuna || '',
        vacunaNombre: aplicacion.vacunaNombre || (vacuna ? vacuna.nombre : ''),
        dosis: aplicacion.dosis || '',
        lote: aplicacion.lote || ''
      };
    });
  }

  function enriquecerRegistro(registro) {
    const limpio = { ...registro };
    delete limpio.direccion;
    limpio.correo = limpio.correo || '';
    limpio.aplicaciones = aplicacionesDe(limpio);
    limpio.confirmado = limpio.confirmado === undefined ? true : limpio.confirmado === true;
    limpio.confirmadoEn = typeof limpio.confirmadoEn === 'string' ? limpio.confirmadoEn : '';
    limpio.validado = limpio.validado === undefined ? limpio.confirmado : limpio.validado === true;
    limpio.validadoPor = typeof limpio.validadoPor === 'string' ? limpio.validadoPor : '';
    limpio.validadoEn = typeof limpio.validadoEn === 'string' ? limpio.validadoEn : '';
    limpio.creadoPor = typeof limpio.creadoPor === 'string' ? limpio.creadoPor : '';
    limpio.creadoPorNombre = typeof limpio.creadoPorNombre === 'string' ? limpio.creadoPorNombre : '';

    const nombreAnterior = String(limpio.nombres || '').trim();
    const claveEjemplo = `${String(limpio.cedula || '').trim().toUpperCase()}|${nombreAnterior}`;
    const nombreEjemploActualizado = EJEMPLOS_ACTUALIZADOS.get(claveEjemplo);
    if (nombreEjemploActualizado) limpio.nombres = nombreEjemploActualizado;

    const partesNombre = separarNombre(limpio.nombres);
    limpio.primerNombre = String(limpio.primerNombre || partesNombre.primerNombre).trim();
    limpio.segundoNombre = String(limpio.segundoNombre || partesNombre.segundoNombre).trim();
    limpio.primerApellido = String(limpio.primerApellido || partesNombre.primerApellido).trim();
    limpio.segundoApellido = String(limpio.segundoApellido || partesNombre.segundoApellido).trim();
    limpio.nombres = [
      limpio.primerNombre, limpio.segundoNombre, limpio.primerApellido, limpio.segundoApellido
    ].filter(Boolean).join(' ') || String(limpio.nombres || '').trim();

    const centro = buscarCentroRegistro(limpio);
    if (!centro) {
      return {
        ...limpio,
        estado: limpio.estado || '',
        municipio: limpio.municipio || '',
        parroquia: limpio.parroquia || ''
      };
    }

    return {
      ...limpio,
      centroId: centro.id,
      centro: centro.nombre,
      estado: centro.estado,
      municipio: centro.municipio,
      parroquia: centro.parroquia
    };
  }

  function opcionesCentrosHTML() {
    const grupos = new Map();
    CENTROS.forEach((centro) => {
      const clave = `${centro.estado} · ${centro.municipio}`;
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push(centro);
    });

    return Array.from(grupos.entries()).map(([grupo, centros]) => `
      <optgroup label="${esc(grupo)}">
        ${centros.map((centro) => `<option value="${esc(centro.id)}">${esc(centro.nombre)} — ${esc(centro.parroquia)}</option>`).join('')}
      </optgroup>`).join('');
  }

  /* ── Selectores buscables ── */
  function inicializarPickerEstados() {
    const estados = Array.from(new Set(CENTROS.map((centro) => centro.estado)))
      .sort((a, b) => a.localeCompare(b, 'es'));
    $('#filtroEstado').innerHTML = '<option value="">Todos los estados</option>' +
      estados.map((estado) => `<option value="${esc(estado)}">${esc(estado)}</option>`).join('');
  }

  function renderCentros() {
    const estado = $('#filtroEstado').value;
    const termino = normalizar($('#buscarCentro').value.trim());
    const seleccionado = $('#centro').value;
    const lista = CENTROS.filter((centro) => {
      if (estado && centro.estado !== estado) return false;
      if (!termino) return true;
      return normalizar([
        centro.nombre, centro.estado, centro.municipio, centro.parroquia
      ].join(' ')).includes(termino);
    });

    if (!lista.length) {
      $('#listaCentros').innerHTML = '<p class="picker-empty">No hay centros que coincidan con la búsqueda.</p>';
      return;
    }

    $('#listaCentros').innerHTML = lista.map((centro) => {
      const activo = centro.id === seleccionado;
      return `
        <button type="button" class="picker-item${activo ? ' is-selected' : ''}"
                data-centro="${esc(centro.id)}" role="option" aria-selected="${activo}">
          <span class="picker-item-title"><i class="fas fa-hospital"></i> ${esc(centro.nombre)}</span>
          <span class="picker-item-meta">${esc(centro.estado)} · ${esc(centro.municipio)} · ${esc(centro.parroquia)}</span>
        </button>`;
    }).join('');
  }

  function abrirCentros() {
    if (esCentro && sesion.centroId) return;
    $('#filtroEstado').value = '';
    $('#buscarCentro').value = '';
    renderCentros();
    $('#dlg-centros').showModal();
    $('#buscarCentro').focus();
  }

  function seleccionarCentro(id) {
    const centro = CENTROS.find((item) => item.id === id);
    if (!centro) return;
    $('#centro').value = centro.id;
    $('#centroSeleccionado').textContent = `${centro.nombre} — ${centro.parroquia}`;
    actualizarUbicacionCentro();
    if ($('#dlg-centros').open) $('#dlg-centros').close();
  }

  function renderListaVacunasAplicacion() {
    const termino = normalizar($('#buscarVacunaAplicacion').value.trim());
    const lista = Object.entries(VACUNAS).filter(([clave, vacuna]) =>
      !termino || normalizar(`${clave} ${vacuna.nombre} ${vacuna.esquema}`).includes(termino));

    if (!lista.length) {
      $('#listaVacunasAplicacion').innerHTML = '<p class="picker-empty">No hay vacunas que coincidan con la búsqueda.</p>';
      return;
    }

    $('#listaVacunasAplicacion').innerHTML = lista.map(([clave, vacuna]) => {
      const activa = clave === vacunaAplicacionSeleccionada;
      return `
        <button type="button" class="picker-item${activa ? ' is-selected' : ''}"
                data-vacuna-aplicacion="${esc(clave)}" role="option" aria-selected="${activa}">
          <span class="picker-item-title"><i class="fas fa-syringe"></i> ${esc(vacuna.nombre)}</span>
          <span class="picker-item-meta">${esc(vacuna.esquema)}</span>
        </button>`;
    }).join('');
  }

  function mostrarDosisAplicacion({ dosis = '' } = {}) {
    const vacuna = VACUNAS[vacunaAplicacionSeleccionada];
    const select = $('#dosisAplicacion');
    const esquema = $('#esquemaAplicacion');

    if (!vacuna) {
      select.innerHTML = '<option value="">Selecciona una vacuna…</option>';
      esquema.textContent = '';
      return;
    }

    select.innerHTML = vacuna.dosis
      .map((d) => `<option value="${esc(d)}">${esc(d)}</option>`)
      .join('');
    if (vacuna.dosis.includes(dosis)) select.value = dosis;
    esquema.textContent = `Esquema de referencia: ${vacuna.esquema}.`;
  }

  function seleccionarVacunaAplicacion(clave) {
    if (!VACUNAS[clave]) return;
    vacunaAplicacionSeleccionada = clave;
    $('#errorAplicacion').classList.add('hidden');
    mostrarDosisAplicacion();
    renderListaVacunasAplicacion();
  }

  function abrirAplicacion(indice = -1) {
    indiceAplicacionEdicion = indice;
    const aplicacion = indice >= 0 ? aplicacionesFormulario[indice] : null;
    vacunaAplicacionSeleccionada = aplicacion ? aplicacion.vacuna : '';

    $('#titulo-aplicacion').textContent = aplicacion ? 'Editar vacuna' : 'Agregar vacuna';
    $('#btnGuardarAplicacionTexto').textContent = aplicacion ? 'Guardar' : 'Agregar';
    $('#buscarVacunaAplicacion').value = '';
    $('#loteAplicacion').value = aplicacion ? aplicacion.lote : '';
    $('#errorAplicacion').classList.add('hidden');

    renderListaVacunasAplicacion();
    mostrarDosisAplicacion({ dosis: aplicacion ? aplicacion.dosis : '' });

    $('#dlg-aplicacion').showModal();
    $('#buscarVacunaAplicacion').focus();
  }

  function guardarAplicacion() {
    const vacuna = VACUNAS[vacunaAplicacionSeleccionada];
    const dosis = $('#dosisAplicacion').value;
    const lote = $('#loteAplicacion').value.trim().toUpperCase();
    const error = $('#errorAplicacion');

    const fallo = (mensaje) => {
      error.textContent = mensaje;
      error.classList.remove('hidden');
      error.focus();
    };

    if (!vacuna) return fallo('Selecciona una vacuna.');
    if (!vacuna.dosis.includes(dosis)) return fallo(`Selecciona una dosis válida para ${vacuna.nombre}.`);
    if (!lote) return fallo(`Indica el lote de ${vacuna.nombre}.`);

    const aplicacion = {
      vacuna: vacunaAplicacionSeleccionada,
      vacunaNombre: vacuna.nombre,
      dosis,
      lote
    };

    if (indiceAplicacionEdicion >= 0) {
      aplicacionesFormulario[indiceAplicacionEdicion] = aplicacion;
    } else {
      aplicacionesFormulario.push(aplicacion);
    }

    renderAplicacionesFormulario();
    $('#dlg-aplicacion').close();
  }

  /* ── Datos ── */
  function registrosEjemplo() {
    const ahora = new Date().toISOString();
    const lista = [
      {
        id: genId(),
        nombres: 'Camila Andrea Torres Rivas',
        cedula: 'V-33098765',
        fechaNacimiento: '2026-08-15',
        sexo: 'Femenino',
        representante: 'Daniela Torres',
        telefono: '0414-555-0187',
        correo: 'daniela.torres@example.com',
        vacuna: 'penta',
        vacunaNombre: VACUNAS.penta.nombre,
        dosis: '1.ª dosis',
        fechaAplicacion: isoHaceDias(3),
        lote: 'PNT-2451',
        centroId: 'hospital-san-juan',
        observaciones: 'Sin reacciones adversas.',
        confirmado: true,
        confirmadoEn: ahora,
        validado: true,
        validadoPor: 'Revisión SISALUD · revisor@sisalud.gob.ve',
        validadoEn: ahora,
        creadoPor: 'centro@sisalud.gob.ve',
        creadoPorNombre: 'Personal Hospital San Juan',
        creadoEn: ahora
      },
      {
        id: genId(),
        nombres: 'Mateo José Rodríguez Pérez',
        cedula: 'V-32456789',
        fechaNacimiento: '2026-06-10',
        sexo: 'Masculino',
        representante: 'Luis Rodríguez',
        telefono: '0424-555-0132',
        correo: 'luis.rodriguez@example.com',
        vacuna: 'polio',
        vacunaNombre: VACUNAS.polio.nombre,
        dosis: '2.ª dosis',
        fechaAplicacion: isoHaceDias(1),
        lote: 'OPV-3390',
        centroId: 'hospital-calabozo',
        observaciones: '',
        confirmado: true,
        confirmadoEn: ahora,
        validado: false,
        validadoPor: '',
        validadoEn: '',
        creadoPor: 'centro@sisalud.gob.ve',
        creadoPorNombre: 'Personal Hospital San Juan',
        creadoEn: ahora
      },
      {
        id: genId(),
        nombres: 'Valentina Sofía Pérez Mendoza',
        cedula: 'V-30567891',
        fechaNacimiento: '2025-10-05',
        sexo: 'Femenino',
        representante: 'María Pérez',
        telefono: '0412-555-0142',
        correo: 'maria.perez@example.com',
        vacuna: 'srp',
        vacunaNombre: VACUNAS.srp.nombre,
        dosis: '1.ª dosis',
        fechaAplicacion: isoHaceDias(0),
        lote: 'SRP-7719',
        centroId: 'ambulatorio-valle-pascua',
        observaciones: 'Fiebre leve el día anterior; se aplicó sin novedad.',
        confirmado: true,
        confirmadoEn: ahora,
        validado: true,
        validadoPor: 'Revisión SISALUD · revisor@sisalud.gob.ve',
        validadoEn: ahora,
        creadoPor: 'centro@sisalud.gob.ve',
        creadoPorNombre: 'Personal Hospital San Juan',
        creadoEn: ahora
      },
      {
        id: genId(),
        nombres: 'Diego Alejandro Hernández Rojas',
        cedula: 'V-29876543',
        fechaNacimiento: '2021-04-20',
        sexo: 'Masculino',
        representante: 'José Hernández',
        telefono: '0416-555-0125',
        correo: '',
        vacuna: 'polio',
        vacunaNombre: VACUNAS.polio.nombre,
        dosis: '2.º refuerzo',
        fechaAplicacion: isoHaceDias(2),
        lote: 'OPV-3407',
        centroId: 'ambulatorio-zaraza',
        observaciones: '',
        confirmado: true,
        confirmadoEn: ahora,
        validado: false,
        validadoPor: '',
        validadoEn: '',
        creadoPor: 'centro@sisalud.gob.ve',
        creadoPorNombre: 'Personal Hospital San Juan',
        creadoEn: ahora
      },
      {
        id: genId(),
        nombres: 'Sofía Valentina Martínez Silva',
        cedula: 'V-31245876',
        fechaNacimiento: '2026-10-12',
        sexo: 'Femenino',
        representante: 'Ana Martínez',
        telefono: '0412-555-0142',
        correo: 'ana.martinez@example.com',
        vacuna: 'bcg',
        vacunaNombre: VACUNAS.bcg.nombre,
        dosis: 'Dosis única',
        fechaAplicacion: isoHaceDias(4),
        lote: 'BCG-8842',
        centroId: 'hospital-altagracia',
        observaciones: 'Aplicada a los cuatro días de nacida.',
        confirmado: true,
        confirmadoEn: ahora,
        validado: true,
        validadoPor: 'Revisión SISALUD · revisor@sisalud.gob.ve',
        validadoEn: ahora,
        creadoPor: 'centro@sisalud.gob.ve',
        creadoPorNombre: 'Personal Hospital San Juan',
        creadoEn: ahora
      }
    ];

    return lista.map(enriquecerRegistro);
  }

  function cargarRegistros() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) {
      const demo = registrosEjemplo();
      guardarEnStorage(demo);
      return demo;
    }
    try {
      const data = JSON.parse(raw);
      const lista = Array.isArray(data) ? data.map(enriquecerRegistro) : [];
      guardarEnStorage(lista);
      return lista;
    } catch {
      return [];
    }
  }

  function guardarEnStorage(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  function persistir(data = registros) {
    return guardarEnStorage(data);
  }

  /* ── Formulario ── */
  function renderAplicacionesFormulario() {
    const contenedor = $('#aplicaciones');
    const vacio = $('#sinAplicaciones');

    if (!aplicacionesFormulario.length) {
      contenedor.innerHTML = '';
      if (vacio) vacio.classList.remove('hidden');
      return;
    }

    if (vacio) vacio.classList.add('hidden');
    contenedor.innerHTML = aplicacionesFormulario.map((aplicacion, indice) => `
      <div class="vacuna-card">
        <div class="vacuna-card-main">
          <span class="vacuna-card-name"><i class="fas fa-syringe"></i> ${esc(aplicacion.vacunaNombre)}</span>
          <span class="chip chip-info">${esc(aplicacion.dosis)}</span>
          <span class="vacuna-card-lote">Lote: <strong>${esc(aplicacion.lote)}</strong></span>
        </div>
        <div class="vacuna-card-actions">
          <button type="button" class="action" data-editar-aplicacion="${indice}">
            <i class="fas fa-pen"></i> Editar
          </button>
          <button type="button" class="action action-danger" data-quitar-aplicacion="${indice}">
            <i class="fas fa-trash"></i> Quitar
          </button>
        </div>
      </div>`).join('');
  }

  function quitarAplicacion(indice) {
    if (indice < 0 || indice >= aplicacionesFormulario.length) return;
    aplicacionesFormulario.splice(indice, 1);
    renderAplicacionesFormulario();
  }

  function reiniciarAplicacionesFormulario() {
    aplicacionesFormulario = [];
    indiceAplicacionEdicion = -1;
    vacunaAplicacionSeleccionada = '';
    renderAplicacionesFormulario();
  }

  function leerAplicaciones() {
    if (!aplicacionesFormulario.length) {
      return { error: 'Agrega al menos una vacuna antes de guardar.' };
    }

    for (const aplicacion of aplicacionesFormulario) {
      const vacuna = VACUNAS[aplicacion.vacuna];
      if (!vacuna) return { error: 'Hay una vacuna inválida en el registro.' };
      if (!vacuna.dosis.includes(aplicacion.dosis)) {
        return { error: `Selecciona una dosis válida para ${vacuna.nombre}.` };
      }
      if (!aplicacion.lote) {
        return { error: `Indica el lote de ${vacuna.nombre}.` };
      }
    }

    return {
      aplicaciones: aplicacionesFormulario.map((aplicacion) => ({ ...aplicacion }))
    };
  }

  function actualizarLimitesFechas() {
    const hoy = hoyISO();
    $('#fechaNacimiento').max = hoy;
    $('#fechaAplicacion').max = hoy;
  }

  function actualizarUbicacionCentro() {
    const centro = CENTROS.find((item) => item.id === $('#centro').value);
    $('#estadoCentro').value = centro ? centro.estado : '';
    $('#municipioCentro').value = centro ? centro.municipio : '';
    $('#parroquiaCentro').value = centro ? centro.parroquia : '';
  }

  function inicializarCentros() {
    inicializarPickerEstados();
    $('#aprobar-centro').innerHTML = '<option value="">Seleccione un centro…</option>' + opcionesCentrosHTML();
    $('#centro').value = '';
    $('#centroSeleccionado').textContent = 'Seleccione un centro…';

    if (esCentro) {
      const centro = S.centroPorId(sesion.centroId);
      if (centro) {
        seleccionarCentro(centro.id);
        $('#btnElegirCentro').disabled = true;
        $('#ayudaCentro').textContent = 'Centro asignado a tu cuenta.';
      } else {
        $('#btnElegirCentro').disabled = false;
        $('#ayudaCentro').textContent = 'Tu cuenta no tiene centro asignado; selecciona uno.';
      }
    } else {
      $('#btnElegirCentro').disabled = false;
      $('#ayudaCentro').textContent = esMaster
        ? 'Como Master puedes registrar en cualquier centro.'
        : 'La ubicación se completa al elegir el establecimiento.';
    }

    actualizarUbicacionCentro();
  }

  function prepararFormulario() {
    $('#fechaAplicacion').value = hoyISO();
    actualizarLimitesFechas();
    renderAplicacionesFormulario();
    actualizarUbicacionCentro();
  }

  function sincronizarSelectores() {
    if (esCentro && sesion.centroId) {
      seleccionarCentro(sesion.centroId);
    } else {
      $('#centro').value = '';
      $('#centroSeleccionado').textContent = 'Seleccione un centro…';
    }
  }

  function resetFormulario() {
    $('#form-registro').reset();
    $('#aviso').classList.add('hidden');
  }

  /* ── Tabla y detalle ── */
  function badgeValidacion(registro) {
    return registro.validado
      ? '<span class="status-chip status-ok"><i class="fas fa-check"></i> Validado</span>'
      : '<span class="status-chip status-pending"><i class="fas fa-clock"></i> Por validar</span>';
  }

  function filaDato(label, value) {
    return `<dt class="detail-label">${label}</dt><dd class="detail-value">${value || '—'}</dd>`;
  }

  function filaHTML(registro) {
    const ubicacion = [registro.municipio, registro.estado].filter(Boolean).join(', ');
    const puedeValidarEste = puedeValidar && !registro.validado;
    const aplicaciones = aplicacionesDe(registro);
    const primera = aplicaciones[0] || {};
    const extra = aplicaciones.length - 1;
    const chipExtra = extra > 0 ? `<span class="chip chip-more" title="${extra} vacuna(s) más">+${extra}</span>` : '';
    return `
      <tr>
        <td>
          <p class="cell-name">${esc(registro.nombres)}</p>
          <p class="cell-sub">${esc(registro.cedula)} · ${esc(textoEdad(registro.fechaNacimiento))}</p>
        </td>
        <td>
          <p>${esc(primera.vacunaNombre || '—')}</p>
          <span class="chip chip-info">${esc(primera.dosis || '—')}</span>${chipExtra}
        </td>
        <td class="cell-mono">
          ${esc(primera.lote || '—')}${chipExtra}
        </td>
        <td class="cell-nowrap">${esc(fmtFecha(registro.fechaAplicacion))}</td>
        <td class="cell-location">
          <strong>${esc(registro.centro)}</strong>
          ${ubicacion ? `<span>${esc(ubicacion)}</span>` : ''}
        </td>
        <td>${badgeValidacion(registro)}</td>
        <td class="text-right">
          <div class="row-actions">
            <button type="button" class="action" data-ver="${esc(registro.id)}">
              <i class="fas fa-eye"></i> Ver
            </button>
            ${puedeValidarEste ? `<button type="button" class="action action-ok" data-validar="${esc(registro.id)}">
              <i class="fas fa-check"></i> Validar
            </button>` : ''}
          </div>
        </td>
      </tr>`;
  }

  function resumenAplicaciones(registro) {
    const aplicaciones = aplicacionesDe(registro);
    if (!aplicaciones.length) return 'sin vacunas';
    if (aplicaciones.length === 1) {
      return `${aplicaciones[0].vacunaNombre} — ${aplicaciones[0].dosis}`;
    }
    return `${aplicaciones.length} vacunas`;
  }

  function registrosVisibles() {
    if (!esCentro) return registros;
    if (!sesion.centroId) return [];
    return registros.filter((registro) => registro.centroId === sesion.centroId);
  }

  function renderTabla() {
    const base = registrosVisibles();
    const query = normalizar($('#buscar').value.trim());
    const filtrados = base.filter((registro) => {
      const aplicacionesTexto = aplicacionesDe(registro)
        .map((aplicacion) => [aplicacion.vacunaNombre, aplicacion.dosis, aplicacion.lote].join(' '))
        .join(' ');
      return normalizar([
        registro.nombres,
        registro.cedula,
        aplicacionesTexto,
        registro.centro,
        registro.estado,
        registro.municipio,
        registro.parroquia,
        registro.correo,
        registro.validadoPor
      ].join(' ')).includes(query);
    });

    $('#contador').textContent = `${base.length} ${base.length === 1 ? 'registro' : 'registros'}`;
    const aplicadasHoy = base.filter((registro) => registro.fechaAplicacion === hoyISO()).length;
    $('#resumen').textContent = `Aplicadas hoy: ${aplicadasHoy}`;

    if (filtrados.length === 0) {
      const mensaje = query
        ? 'No hay registros que coincidan con la búsqueda.'
        : esCentro
          ? (sesion.centroId
            ? 'Aún no hay registros en tu centro. Usa el formulario para agregar el primero.'
            : 'Tu cuenta no tiene un centro asignado. Contacta al Master.')
          : 'Aún no hay registros. Usa el formulario para agregar el primero.';
      $('#tabla').innerHTML = `
        <tr>
          <td colspan="7" class="empty-cell">${mensaje}</td>
        </tr>`;
      return;
    }

    $('#tabla').innerHTML = filtrados.map(filaHTML).join('');
  }

  function detalleHTML(registro, { revision = false } = {}) {
    return `
      <p class="detail-name">${esc(registro.nombres)}</p>
      <p class="detail-meta">${esc(registro.cedula)} · ${esc(textoEdad(registro.fechaNacimiento))} · ${esc(registro.sexo)}</p>

      <p class="detail-section">Paciente</p>
      <div class="detail-grid">
        ${filaDato('Primer nombre', esc(registro.primerNombre))}
        ${filaDato('Segundo nombre', esc(registro.segundoNombre))}
        ${filaDato('Primer apellido', esc(registro.primerApellido))}
        ${filaDato('Segundo apellido', esc(registro.segundoApellido))}
        ${filaDato('Nacimiento', esc(fmtFecha(registro.fechaNacimiento)))}
        ${filaDato('Representante', esc(registro.representante))}
        ${filaDato('Teléfono', esc(registro.telefono))}
        ${filaDato('Teléfono habitacional', esc(registro.telefonoCasa))}
        ${filaDato('Correo', esc(registro.correo))}
      </div>

      <p class="detail-section">Vacunas aplicadas</p>
      <div class="detail-apps">
        ${aplicacionesDe(registro).map((aplicacion) => `
          <div class="detail-app">
            <span class="detail-app-name"><i class="fas fa-syringe"></i> ${esc(aplicacion.vacunaNombre || '—')}</span>
            <span class="chip chip-info">${esc(aplicacion.dosis || '—')}</span>
            <span class="detail-app-lote">Lote: <strong>${esc(aplicacion.lote || '—')}</strong></span>
          </div>`).join('') || '<p class="detail-empty">Sin vacunas registradas.</p>'}
      </div>

      <p class="detail-section">Aplicación y centro</p>
      <div class="detail-grid">
        ${filaDato('Aplicación', esc(fmtFecha(registro.fechaAplicacion)))}
        ${filaDato('Estado', esc(registro.estado))}
        ${filaDato('Municipio', esc(registro.municipio))}
        ${filaDato('Parroquia', esc(registro.parroquia))}
        ${filaDato('Centro', esc(registro.centro))}
        ${filaDato('Observaciones', esc(registro.observaciones))}
      </div>

      ${revision ? '' : `
        <p class="detail-section">Verificación</p>
        <div class="detail-grid">
          ${filaDato('Estado', badgeValidacion(registro))}
          ${filaDato('Validado por', esc(registro.validadoPor || '—'))}
          ${filaDato('Fecha de validación', esc(registro.validadoEn ? fmtFechaHora(registro.validadoEn) : '—'))}
        </div>`}

      <p class="detail-section">Trazabilidad</p>
      <div class="detail-grid">
        ${filaDato('Registrado por', esc(registro.creadoPorNombre || registro.creadoPor || '—'))}
        ${filaDato('Creado', esc(registro.creadoEn ? fmtFechaHora(registro.creadoEn) : '—'))}
        ${filaDato('Confirmado', esc(registro.confirmadoEn ? fmtFechaHora(registro.confirmadoEn) : '—'))}
      </div>`;
  }

  function normalizarCedula(valor) {
    return String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function registrosDelPaciente(registro) {
    const cedula = normalizarCedula(registro.cedula);
    if (!cedula) return [registro];
    return registrosVisibles().filter((item) => normalizarCedula(item.cedula) === cedula);
  }

  function descargarConstancia(registro) {
    if (!window.SISALUD_PDF) {
      mostrarAviso('No se pudo cargar el generador de PDF.', 'error');
      return;
    }

    const delPaciente = registrosDelPaciente(registro);
    try {
      window.SISALUD_PDF.descargar(delPaciente.length ? delPaciente : [registro]);
      mostrarAviso('Constancia PDF generada.');
    } catch (err) {
      mostrarAviso(err.message || 'No se pudo generar la constancia PDF.', 'error');
    }
  }

  function abrirDetalle(id) {
    const registro = registros.find((item) => item.id === id);
    if (!registro) return;
    registroDetalle = registro;
    $('#detalle-contenido').innerHTML = detalleHTML(registro);
    const boton = $('#btn-validar');
    boton.hidden = !(puedeValidar && !registro.validado);
    boton.dataset.id = registro.id;
    const delPaciente = registrosDelPaciente(registro);
    $('#btn-pdf-detalle').hidden = !delPaciente.some((item) => aplicacionesDe(item).length);
    $('#dlg-detalle').showModal();
  }

  function validarRegistro(id) {
    if (!puedeValidar) return;
    const indice = registros.findIndex((item) => item.id === id);
    if (indice < 0) return;

    const actualizado = {
      ...registros[indice],
      validado: true,
      validadoPor: `${sesion.nombre} · ${sesion.correo}`,
      validadoEn: new Date().toISOString()
    };
    const siguiente = registros.slice();
    siguiente[indice] = actualizado;

    if (!persistir(siguiente)) {
      mostrarAviso('No se pudo guardar la validación en este navegador.', 'error');
      return;
    }

    registros = siguiente;
    renderTabla();
    if ($('#dlg-detalle').open) $('#dlg-detalle').close();
    mostrarAviso(`Registro validado: ${actualizado.nombres} · ${resumenAplicaciones(actualizado)}.`);
  }

  function mostrarConfirmacion(registro) {
    $('#aviso').classList.add('hidden');
    $('#confirmar-contenido').innerHTML = `
      <div class="review-banner">
        <i class="fas fa-info-circle"></i>
        <span>Este registro aún no se ha guardado. Revísalo y confirma para incorporarlo a la tabla; luego quedará pendiente de validación por el Revisor.</span>
      </div>
      ${detalleHTML(registro, { revision: true })}`;
    $('#confirmar-error').textContent = '';
    $('#confirmar-error').classList.add('hidden');
    $('#chk-confirmar').checked = false;
    $('#btn-confirmar-guardar').disabled = true;
    $('#dlg-confirmar').showModal();
    $('#chk-confirmar').focus();
  }

  function confirmarRegistro() {
    if (!registroPendiente || !$('#chk-confirmar').checked) return;

    const registro = {
      ...registroPendiente,
      confirmado: true,
      confirmadoEn: new Date().toISOString(),
      validado: false,
      validadoPor: '',
      validadoEn: ''
    };

    const siguiente = [registro, ...registros];
    if (!persistir(siguiente)) {
      const error = $('#confirmar-error');
      error.textContent = 'No se pudo guardar en este navegador. Verifica el espacio disponible e intenta de nuevo.';
      error.classList.remove('hidden');
      error.focus();
      return;
    }

    registros = siguiente;
    renderTabla();
    registroPendiente = null;
    $('#dlg-confirmar').close();
    resetFormulario();
    mostrarAviso(`Registro confirmado: ${registro.nombres} · ${resumenAplicaciones(registro)}.`);
    $('#primerNombre').focus();
  }

  /* ── Usuarios ── */
  function actualizarBadgePendientes() {
    const total = S.contarPendientes();
    const badge = $('#badgePendientes');
    badge.textContent = total;
    badge.style.display = total > 0 ? '' : 'none';
  }

  function renderUsuarios() {
    if (!esMaster) return;

    const usuarios = S.getUsuarios();
    const pendientes = usuarios.filter((u) => u.estado === 'pendiente');
    const aprobados = usuarios.filter((u) => u.estado === 'aprobado' || u.estado === 'suspendido');

    $('#contadorPendientes').textContent = `${pendientes.length} ${pendientes.length === 1 ? 'pendiente' : 'pendientes'}`;
    $('#contadorUsuarios').textContent = `${aprobados.length} ${aprobados.length === 1 ? 'usuario' : 'usuarios'}`;
    actualizarBadgePendientes();

    $('#tablaPendientes').innerHTML = pendientes.length === 0
      ? '<tr><td colspan="6" class="empty-cell">No hay solicitudes pendientes.</td></tr>'
      : pendientes.map((u) => {
        const centro = S.centroPorId(u.centroId);
        return `
          <tr>
            <td><p class="cell-name">${esc(u.nombre)}</p></td>
            <td class="cell-mono">${esc(u.correo)}</td>
            <td><span class="chip chip-info">${esc(S.etiquetaRol(u.rol))}</span></td>
            <td class="cell-location">${centro ? `<strong>${esc(centro.nombre)}</strong><span>${esc(centro.municipio)}</span>` : '—'}</td>
            <td class="cell-nowrap">${esc(fmtFechaHora(u.creadoEn))}</td>
            <td>
              <div class="row-actions">
                <button type="button" class="action action-ok" data-aprobar="${esc(u.id)}">
                  <i class="fas fa-check"></i> Aprobar
                </button>
                <button type="button" class="action action-danger" data-rechazar="${esc(u.id)}">
                  <i class="fas fa-times"></i> Rechazar
                </button>
              </div>
            </td>
          </tr>`;
      }).join('');

    $('#tablaUsuarios').innerHTML = aprobados.length === 0
      ? '<tr><td colspan="6" class="empty-cell">Todavía no hay usuarios aprobados.</td></tr>'
      : aprobados.map((u) => {
        const centro = S.centroPorId(u.centroId);
        const esPropio = u.id === sesion.userId;
        const estado = u.estado === 'suspendido'
          ? '<span class="status-chip status-suspended"><i class="fas fa-ban"></i> Suspendido</span>'
          : '<span class="status-chip status-ok"><i class="fas fa-check"></i> Aprobado</span>';
        const accion = esPropio
          ? '<span class="chip chip-info">Tú</span>'
          : u.estado === 'suspendido'
            ? `<button type="button" class="action action-ok" data-reactivar="${esc(u.id)}"><i class="fas fa-rotate-left"></i> Reactivar</button>`
            : `<button type="button" class="action action-danger" data-suspender="${esc(u.id)}"><i class="fas fa-ban"></i> Suspender</button>`;
        return `
          <tr>
            <td><p class="cell-name">${esc(u.nombre)}</p></td>
            <td class="cell-mono">${esc(u.correo)}</td>
            <td>${esc(S.etiquetaRol(u.rol))}</td>
            <td class="cell-location">${centro ? `<strong>${esc(centro.nombre)}</strong><span>${esc(centro.municipio)}</span>` : '—'}</td>
            <td>${estado}</td>
            <td><div class="row-actions">${accion}</div></td>
          </tr>`;
      }).join('');
  }

  function actualizarCentroAprobar() {
    const esRolCentro = $('#aprobar-rol').value === 'centro';
    $('#aprobar-centro-wrap').hidden = !esRolCentro;
    $('#aprobar-centro').required = esRolCentro;
  }

  function abrirAprobar(id) {
    const usuario = S.buscarUsuario(id);
    if (!usuario) return;
    usuarioAprobar = usuario;

    $('#aprobar-resumen').innerHTML = `Solicitud de <strong>${esc(usuario.nombre)}</strong> · ${esc(usuario.correo)}<br>Rol solicitado: ${esc(S.etiquetaRol(usuario.rol))}`;
    $('#aprobar-rol').value = usuario.rol;
    $('#aprobar-centro').innerHTML = '<option value="">Seleccione un centro…</option>' + opcionesCentrosHTML();
    $('#aprobar-centro').value = usuario.centroId || '';
    $('#aprobar-error').classList.add('hidden');
    actualizarCentroAprobar();
    $('#dlg-aprobar').showModal();
  }

  function pedirConfirmacion({ titulo, mensaje, texto, accion }) {
    $('#titulo-accion').textContent = titulo;
    $('#accion-mensaje').textContent = mensaje;
    $('#btn-confirmar-accion').innerHTML = `<i class="fas fa-check"></i> ${esc(texto || 'Confirmar')}`;
    accionConfirmar = accion;
    $('#dlg-confirmar-accion').showModal();
  }

  /* ── Avisos y sesión ── */
  function mostrarAviso(mensaje, tipo = 'ok') {
    const aviso = $('#aviso');
    aviso.className = 'toast ' + (tipo === 'ok' ? 'toast-ok' : 'toast-error');
    aviso.textContent = mensaje;
    window.clearTimeout(mostrarAviso.timer);
    mostrarAviso.timer = window.setTimeout(() => aviso.classList.add('hidden'), 5000);
  }

  function configurarSesion() {
    const rol = ROLES[sesion.rol] || { corto: sesion.rol, nombre: sesion.rol };
    $('#chipNombre').textContent = sesion.nombre;
    $('#chipRol').textContent = rol.corto;
    $('#chipUsuario').title = sesion.correo;
    $('#fecha-hoy').textContent = (() => {
      const fecha = new Date().toLocaleDateString('es-VE', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      });
      return fecha.charAt(0).toUpperCase() + fecha.slice(1);
    })();

    $('#navUsuariosItem').hidden = !esMaster;

    if (esRevisor) {
      $('#panelFormulario').hidden = true;
      $('#layoutRegistro').classList.add('solo-tabla');
      $('#subtituloRol').textContent = 'Consulta los registros y valida las dosis aplicadas.';
      $('#chipCentro').innerHTML = '<i class="fas fa-users"></i> Todos los centros';
    } else if (esCentro) {
      const centro = S.centroPorId(sesion.centroId);
      $('#subtituloRol').textContent = centro
        ? `Registra dosis para ${centro.nombre} y consulta solo el historial de tu centro.`
        : 'Registra las dosis aplicadas en tu centro de salud.';
      $('#chipCentro').innerHTML = `<i class="fas fa-hospital"></i> ${esc(centro ? centro.nombre : 'Sin centro asignado')}`;
      $('#titulo-tabla').innerHTML = '<i class="fas fa-list-check"></i> Registros de mi centro';
    } else {
      $('#subtituloRol').textContent = 'Administra usuarios y supervisa los registros de vacunación.';
      $('#chipCentro').innerHTML = '<i class="fas fa-crown"></i> Administración Master';
    }
  }

  function mostrarVista(vista) {
    const usuarios = vista === 'usuarios' && esMaster;
    $('#vistaRegistro').hidden = usuarios;
    $('#vistaUsuarios').hidden = !usuarios;
    $('#navRegistro').classList.toggle('active', !usuarios);
    $('#navUsuarios').classList.toggle('active', usuarios);
    if (usuarios) renderUsuarios();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ── Eventos ── */
  function conectarEventos() {
    $('#form-registro').addEventListener('submit', (event) => {
      event.preventDefault();
      actualizarLimitesFechas();
      const datos = new FormData(event.target);

      const primerNombre = String(datos.get('primerNombre') || '').trim();
      const segundoNombre = String(datos.get('segundoNombre') || '').trim();
      const primerApellido = String(datos.get('primerApellido') || '').trim();
      const segundoApellido = String(datos.get('segundoApellido') || '').trim();

      if (!primerNombre || !segundoNombre || !primerApellido || !segundoApellido) {
        mostrarAviso('Completa los cuatro campos del nombre del paciente.', 'error');
        return;
      }

      const resultado = leerAplicaciones();
      if (resultado.error) {
        mostrarAviso(resultado.error, 'error');
        return;
      }
      const aplicaciones = resultado.aplicaciones;
      if (!aplicaciones.length) {
        mostrarAviso('Agrega al menos una vacuna.', 'error');
        return;
      }

      const centroId = esCentro
        ? (sesion.centroId || String(datos.get('centro') || ''))
        : String(datos.get('centro') || '');
      const centro = CENTROS.find((item) => item.id === centroId);
      if (!centro) {
        mostrarAviso('Selecciona el centro de salud.', 'error');
        return;
      }

      const fechaNacimiento = String(datos.get('fechaNacimiento') || '');
      const fechaAplicacion = String(datos.get('fechaAplicacion') || '');
      if (fechaNacimiento && fechaAplicacion && fechaAplicacion < fechaNacimiento) {
        mostrarAviso('La fecha de aplicación no puede ser anterior al nacimiento.', 'error');
        return;
      }

      registroPendiente = {
        id: genId(),
        primerNombre,
        segundoNombre,
        primerApellido,
        segundoApellido,
        nombres: [primerNombre, segundoNombre, primerApellido, segundoApellido].join(' '),
        cedula: String(datos.get('cedula') || '').trim().toUpperCase(),
        fechaNacimiento,
        sexo: String(datos.get('sexo') || ''),
        representante: String(datos.get('representante') || '').trim(),
        telefono: String(datos.get('telefono') || '').trim(),
        telefonoCasa: String(datos.get('telefonoCasa') || '').trim(),
        correo: String(datos.get('correo') || '').trim(),
        aplicaciones,
        vacuna: aplicaciones[0].vacuna,
        vacunaNombre: aplicaciones[0].vacunaNombre,
        dosis: aplicaciones[0].dosis,
        lote: aplicaciones[0].lote,
        fechaAplicacion,
        centroId: centro.id,
        centro: centro.nombre,
        estado: centro.estado,
        municipio: centro.municipio,
        parroquia: centro.parroquia,
        observaciones: String(datos.get('observaciones') || '').trim(),
        confirmado: false,
        confirmadoEn: '',
        validado: false,
        validadoPor: '',
        validadoEn: '',
        creadoPor: sesion.correo,
        creadoPorNombre: sesion.nombre,
        creadoEn: new Date().toISOString()
      };

      mostrarConfirmacion(registroPendiente);
    });

    $('#form-registro').addEventListener('reset', () => {
      $('#aviso').classList.add('hidden');
      window.setTimeout(() => {
        sincronizarSelectores();
        reiniciarAplicacionesFormulario();
        prepararFormulario();
      }, 0);
    });

    $('#btnElegirCentro').addEventListener('click', abrirCentros);
    $('#filtroEstado').addEventListener('change', renderCentros);
    $('#buscarCentro').addEventListener('input', renderCentros);
    $('#listaCentros').addEventListener('click', (event) => {
      const item = event.target.closest('[data-centro]');
      if (item) seleccionarCentro(item.dataset.centro);
    });

    $('#btnAgregarAplicacion').addEventListener('click', () => abrirAplicacion(-1));
    $('#aplicaciones').addEventListener('click', (event) => {
      const editar = event.target.closest('[data-editar-aplicacion]');
      if (editar) {
        abrirAplicacion(Number(editar.dataset.editarAplicacion));
        return;
      }
      const quitar = event.target.closest('[data-quitar-aplicacion]');
      if (quitar) quitarAplicacion(Number(quitar.dataset.quitarAplicacion));
    });

    $('#buscarVacunaAplicacion').addEventListener('input', renderListaVacunasAplicacion);
    $('#listaVacunasAplicacion').addEventListener('click', (event) => {
      const item = event.target.closest('[data-vacuna-aplicacion]');
      if (item) seleccionarVacunaAplicacion(item.dataset.vacunaAplicacion);
    });
    $('#dosisAplicacion').addEventListener('change', () => {
      $('#errorAplicacion').classList.add('hidden');
    });
    $('#loteAplicacion').addEventListener('focusout', (event) => {
      event.target.value = event.target.value.trim().toUpperCase();
    });
    $('#btnGuardarAplicacion').addEventListener('click', guardarAplicacion);

    $('#cedula').addEventListener('blur', (event) => {
      let valor = event.target.value.trim().toUpperCase().replace(/\s+/g, '');
      if (/^\d+$/.test(valor)) valor = `V-${valor}`;
      if (/^[VEJP]-?\d+$/.test(valor) && !valor.includes('-')) valor = `${valor[0]}-${valor.slice(1)}`;
      event.target.value = valor;
    });

    $('#buscar').addEventListener('input', renderTabla);

    $('#tabla').addEventListener('click', (event) => {
      const ver = event.target.closest('[data-ver]');
      if (ver) {
        abrirDetalle(ver.dataset.ver);
        return;
      }
      const validar = event.target.closest('[data-validar]');
      if (validar) validarRegistro(validar.dataset.validar);
    });

    $('#chk-confirmar').addEventListener('change', () => {
      $('#btn-confirmar-guardar').disabled = !$('#chk-confirmar').checked || !registroPendiente;
    });

    $('#btn-confirmar-guardar').addEventListener('click', confirmarRegistro);

    $('#dlg-confirmar').addEventListener('close', () => {
      if ($('#dlg-confirmar').open) return;
      registroPendiente = null;
      $('#chk-confirmar').checked = false;
      $('#btn-confirmar-guardar').disabled = true;
      $('#confirmar-error').classList.add('hidden');
    });

    $('#btn-validar').addEventListener('click', () => {
      const id = $('#btn-validar').dataset.id;
      if (id) validarRegistro(id);
    });

    $('#btn-pdf-detalle').addEventListener('click', () => {
      if (registroDetalle) descargarConstancia(registroDetalle);
    });

    $('#btn-salir').addEventListener('click', () => {
      S.logout();
      window.location.href = 'index.html';
    });

    $$('[data-vista]').forEach((boton) => {
      boton.addEventListener('click', () => mostrarVista(boton.dataset.vista));
    });

    $$('[data-cerrar]').forEach((boton) => {
      boton.addEventListener('click', () => {
        const dialogo = document.getElementById(boton.dataset.cerrar);
        if (dialogo && dialogo.open) dialogo.close();
      });
    });

    $('#vistaUsuarios').addEventListener('click', (event) => {
      const aprobar = event.target.closest('[data-aprobar]');
      if (aprobar) {
        abrirAprobar(aprobar.dataset.aprobar);
        return;
      }

      const rechazar = event.target.closest('[data-rechazar]');
      if (rechazar) {
        const usuario = S.buscarUsuario(rechazar.dataset.rechazar);
        if (!usuario) return;
        pedirConfirmacion({
          titulo: 'Rechazar solicitud',
          mensaje: `¿Rechazar la solicitud de ${usuario.nombre} (${usuario.correo})? Su correo no podrá ingresar.`,
          texto: 'Rechazar',
          accion: () => {
            S.rechazarUsuario(usuario.id, sesion);
            renderUsuarios();
            mostrarAviso(`Solicitud rechazada: ${usuario.correo}.`);
          }
        });
        return;
      }

      const suspender = event.target.closest('[data-suspender]');
      if (suspender) {
        const usuario = S.buscarUsuario(suspender.dataset.suspender);
        if (!usuario) return;
        pedirConfirmacion({
          titulo: 'Suspender usuario',
          mensaje: `¿Suspender el acceso de ${usuario.nombre} (${usuario.correo})?`,
          texto: 'Suspender',
          accion: () => {
            S.cambiarEstadoUsuario(usuario.id, 'suspendido', sesion);
            renderUsuarios();
            mostrarAviso(`Usuario suspendido: ${usuario.correo}.`);
          }
        });
        return;
      }

      const reactivar = event.target.closest('[data-reactivar]');
      if (reactivar) {
        const usuario = S.buscarUsuario(reactivar.dataset.reactivar);
        if (!usuario) return;
        pedirConfirmacion({
          titulo: 'Reactivar usuario',
          mensaje: `¿Reactivar el acceso de ${usuario.nombre} (${usuario.correo})?`,
          texto: 'Reactivar',
          accion: () => {
            S.cambiarEstadoUsuario(usuario.id, 'aprobado', sesion);
            renderUsuarios();
            mostrarAviso(`Usuario reactivado: ${usuario.correo}.`);
          }
        });
      }
    });

    $('#aprobar-rol').addEventListener('change', actualizarCentroAprobar);

    $('#btn-aprobar').addEventListener('click', () => {
      if (!usuarioAprobar) return;
      const error = $('#aprobar-error');
      const rolAprobado = $('#aprobar-rol').value;
      try {
        S.aprobarUsuario(usuarioAprobar.id, {
          rol: rolAprobado,
          centroId: $('#aprobar-centro').value
        }, sesion);
        const aprobado = usuarioAprobar;
        usuarioAprobar = null;
        $('#dlg-aprobar').close();
        renderUsuarios();
        mostrarAviso(`Solicitud aprobada: ${aprobado.correo} · ${S.etiquetaRol(rolAprobado)}.`);
      } catch (err) {
        error.textContent = err.message;
        error.classList.remove('hidden');
      }
    });

    $('#btn-confirmar-accion').addEventListener('click', () => {
      if (!accionConfirmar) return;
      try {
        accionConfirmar();
        $('#dlg-confirmar-accion').close();
      } catch (err) {
        mostrarAviso(err.message, 'error');
      }
    });

    $('#dlg-confirmar-accion').addEventListener('close', () => {
      accionConfirmar = null;
    });

    $('#dlg-aprobar').addEventListener('close', () => {
      usuarioAprobar = null;
      $('#aprobar-error').classList.add('hidden');
    });

    $('#dlg-detalle').addEventListener('close', () => {
      registroDetalle = null;
    });

    window.addEventListener('sisalud:usuarios', () => {
      if (esMaster) renderUsuarios();
      else actualizarBadgePendientes();
    });

    window.addEventListener('storage', (event) => {
      if (!event.key || event.key === STORAGE_KEY) {
        registros = cargarRegistros();
        renderTabla();
      }
      if (!event.key || event.key === S.KEY_USUARIOS || event.key === S.KEY_SESION) {
        const actual = S.getSession();
        if (!actual) {
          S.logout();
          window.location.replace('index.html');
          return;
        }
        sesion = actual;
        if (esMaster) renderUsuarios();
      }
    });
  }

  async function iniciar() {
    try {
      await S.init();
    } catch {
      window.alert('No se pudo inicializar el almacenamiento local del navegador.');
      return;
    }

    sesion = S.requireSession();
    if (!sesion) return;

    esCentro = sesion.rol === 'centro';
    esRevisor = sesion.rol === 'revisor';
    esMaster = sesion.rol === 'master';
    puedeValidar = esRevisor || esMaster;

    configurarSesion();
    inicializarCentros();
    registros = cargarRegistros();
    prepararFormulario();
    renderTabla();
    if (esMaster) renderUsuarios();
    actualizarBadgePendientes();
    conectarEventos();
  }

  iniciar();
})();
