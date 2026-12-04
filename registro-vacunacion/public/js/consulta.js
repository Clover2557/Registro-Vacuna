/* ============================================================
   Consulta pública de vacunas por cédula · SISALUD Guárico
   Permite a cualquier persona buscar sus vacunas registradas en
   este navegador y descargar una constancia en PDF.
   ============================================================ */
(function () {
  'use strict';

  const STORAGE_KEY = 'vacunacion_registros_v1';
  const $ = (sel) => document.querySelector(sel);

  let resultado = [];

  function normalizarCedula(valor) {
    return String(valor || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function soloDigitos(valor) {
    return String(valor || '').replace(/\D/g, '');
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (caracter) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[caracter]));
  }

  function coincideCedula(registro, consulta) {
    const buscada = normalizarCedula(consulta);
    const registrada = normalizarCedula(registro.cedula);
    if (!buscada || !registrada) return false;
    if (buscada === registrada) return true;
    // Si la persona escribe solo números, se ignora el prefijo V/E.
    return /^\d+$/.test(buscada) && soloDigitos(registrada) === buscada;
  }

  function leerRegistros() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function datosPaciente(registros) {
    const base = registros.find((registro) => registro.nombres || registro.primerNombre) || registros[0] || {};
    const nombres = base.nombres
      || [base.primerNombre, base.segundoNombre, base.primerApellido, base.segundoApellido]
        .filter(Boolean)
        .join(' ')
      || 'Paciente';

    return {
      nombres,
      cedula: base.cedula || '—',
      fechaNacimiento: base.fechaNacimiento || ''
    };
  }

  function filasDe(registros) {
    const filas = [];

    registros.forEach((registro) => {
      const aplicaciones = window.SISALUD_PDF.aplicacionesDe(registro);
      const validado = window.SISALUD_PDF.validadoDe(registro);
      const centro = window.SISALUD_PDF.centroDe(registro);

      aplicaciones.forEach((aplicacion) => {
        filas.push({
          ...aplicacion,
          fecha: registro.fechaAplicacion || '',
          centro,
          validado
        });
      });
    });

    return filas.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
  }

  function cerrar() {
    const dialogo = $('#dlg-consulta');
    if (dialogo && dialogo.open) dialogo.close();
  }

  function render(registros, cedula) {
    const dialogo = $('#dlg-consulta');
    const contenido = $('#consultaResultado');
    const botonPdf = $('#btnDescargarConstancia');
    const titulo = $('#consultaTitulo');
    const subtitulo = $('#consultaSub');

    if (!registros.length) {
      titulo.textContent = 'Consulta de vacunas';
      subtitulo.textContent = 'No encontramos registros para esa cédula.';
      contenido.innerHTML = `
        <div class="consulta-empty">
          <i class="fas fa-search"></i>
          <p>No hay vacunas registradas para la cédula <strong>${esc(cedula)}</strong>.</p>
          <p class="consulta-empty-hint">Verifica el número o consulta en el centro donde te vacunaron. En este prototipo los datos solo existen en el navegador donde se registraron.</p>
        </div>`;
      botonPdf.hidden = true;
    } else {
      const paciente = datosPaciente(registros);
      const filas = filasDe(registros);
      titulo.textContent = 'Vacunas registradas';
      subtitulo.textContent = `Constancia de ${paciente.nombres}`;

      contenido.innerHTML = `
        <div class="consulta-paciente">
          <h3>${esc(paciente.nombres)}</h3>
          <p>
            <strong>${esc(paciente.cedula)}</strong>
            ${paciente.fechaNacimiento
              ? ` · Nacimiento: ${esc(window.SISALUD_PDF.fmtFecha(paciente.fechaNacimiento))} · ${esc(window.SISALUD_PDF.textoEdad(paciente.fechaNacimiento))}`
              : ''}
          </p>
        </div>
        <div class="consulta-tabla-wrap">
          <table class="consulta-tabla">
            <thead>
              <tr>
                <th>Vacuna</th>
                <th>Dosis</th>
                <th>Lote</th>
                <th>Fecha</th>
                <th>Centro</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              ${filas.map((fila) => `
                <tr>
                  <td>${esc(fila.vacunaNombre)}</td>
                  <td>${esc(fila.dosis)}</td>
                  <td class="consulta-lote">${esc(fila.lote)}</td>
                  <td>${esc(window.SISALUD_PDF.fmtFecha(fila.fecha))}</td>
                  <td>${esc(fila.centro)}</td>
                  <td>
                    <span class="consulta-chip ${fila.validado ? 'ok' : 'pendiente'}">
                      ${fila.validado ? 'Validado' : 'Por validar'}
                    </span>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        <p class="consulta-nota">
          <i class="fas fa-info-circle"></i>
          Datos guardados solo en este navegador. La constancia PDF incluye todas las vacunas del paciente.
        </p>`;
      botonPdf.hidden = false;
    }

    if (!dialogo.open) dialogo.showModal();
    contenido.focus();
  }

  function consultar(cedula) {
    resultado = leerRegistros().filter((registro) => coincideCedula(registro, cedula));
    render(resultado, cedula);
  }

  function iniciar() {
    const form = $('#formConsulta');
    if (!form) return;

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = $('#consultaCedula');
      const valor = input.value.trim();
      if (!valor) {
        input.focus();
        return;
      }
      consultar(valor);
    });

    $('#consultaCerrar').addEventListener('click', cerrar);
    $('#consultaCerrar2').addEventListener('click', cerrar);

    const dialogo = $('#dlg-consulta');
    dialogo.addEventListener('click', (event) => {
      if (event.target === dialogo) cerrar();
    });

    $('#btnDescargarConstancia').addEventListener('click', () => {
      if (!resultado.length) return;
      try {
        window.SISALUD_PDF.descargar(resultado);
      } catch (err) {
        const aviso = document.createElement('p');
        aviso.className = 'consulta-error';
        aviso.textContent = err.message || 'No se pudo generar el PDF.';
        $('#consultaResultado').appendChild(aviso);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
