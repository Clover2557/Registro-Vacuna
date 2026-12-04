/* ============================================================
   Constancia de vacunación en PDF · SISALUD Guárico
   Genera una sola constancia con TODAS las vacunas del paciente,
   ordenadas de la más reciente a la más antigua.

   Fase 2 (envío por correo, requiere backend):
   POST /api/certificados/enviar
   { cedula: 'V-12345678', correo: 'paciente@correo.com', pdfBase64: '...' }

   Para obtener el PDF reutilizable:
     const { doc, nombre, paciente } = SISALUD_PDF.construirPDF(registros);
     const pdfBase64 = doc.output('datauristring').split(',')[1];
   ============================================================ */
(function () {
  'use strict';

  const DATOS = window.SISALUD_DATOS || {};
  const CENTROS = DATOS.CENTROS || [];
  const VACUNAS = DATOS.VACUNAS || {};

  const MARGEN = 15;
  const ANCHO = 210;
  const ALTO = 297;
  const ANCHO_UTIL = ANCHO - MARGEN * 2;

  const COLOR = {
    azul: [0, 36, 125],
    azulClaro: [232, 237, 247],
    rojo: [207, 20, 43],
    amarillo: [244, 208, 63],
    gris: [108, 117, 125],
    grisClaro: [248, 249, 250],
    borde: [222, 226, 230],
    texto: [33, 37, 41],
    ok: [27, 110, 58],
    pendiente: [122, 93, 0]
  };

  const COLUMNAS = [
    { key: 'vacunaNombre', label: 'Vacuna', ancho: 50 },
    { key: 'dosis', label: 'Dosis', ancho: 28 },
    { key: 'lote', label: 'Lote', ancho: 24 },
    { key: 'fecha', label: 'Fecha', ancho: 23 },
    { key: 'centro', label: 'Centro', ancho: 37 },
    { key: 'estado', label: 'Estado', ancho: 18 }
  ];

  function fmtFecha(iso) {
    const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : (iso || '—');
  }

  function fechaEmision() {
    const fecha = new Date();
    return [
      String(fecha.getDate()).padStart(2, '0'),
      String(fecha.getMonth() + 1).padStart(2, '0'),
      fecha.getFullYear()
    ].join('/');
  }

  function aniosCumplidos(iso) {
    if (!iso) return null;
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

  // Acepta registros nuevos (aplicaciones) y viejos (campos planos).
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
        vacunaNombre: aplicacion.vacunaNombre || (vacuna ? vacuna.nombre : '') || '—',
        dosis: aplicacion.dosis || '—',
        lote: aplicacion.lote || '—'
      };
    });
  }

  function centroDe(registro) {
    const centro = CENTROS.find((item) => item.id === registro.centroId)
      || CENTROS.find((item) => item.nombre === registro.centro);
    return centro ? centro.nombre : (registro.centro || '—');
  }

  function validadoDe(registro) {
    const confirmado = registro.confirmado === undefined ? true : registro.confirmado === true;
    return registro.validado === undefined ? confirmado : registro.validado === true;
  }

  function estadoDe(registro) {
    return validadoDe(registro) ? 'Validado' : 'Por validar';
  }

  function nombreArchivo(cedula) {
    const limpio = String(cedula || 'paciente')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return `constancia-vacunacion-${limpio || 'paciente'}.pdf`;
  }

  function ajustarTexto(doc, texto, ancho) {
    let valor = String(texto == null ? '' : texto);
    if (doc.getTextWidth(valor) <= ancho) return valor;
    while (valor.length > 1 && doc.getTextWidth(`${valor}...`) > ancho) {
      valor = valor.slice(0, -1);
    }
    return `${valor}...`;
  }

  function dividirTexto(doc, texto, ancho) {
    const palabras = String(texto == null ? '' : texto).split(/\s+/).filter(Boolean);
    const lineas = [];
    let actual = '';

    for (const palabra of palabras) {
      const prueba = actual ? `${actual} ${palabra}` : palabra;
      if (doc.getTextWidth(prueba) <= ancho) {
        actual = prueba;
      } else {
        if (actual) lineas.push(actual);
        actual = palabra;
      }
    }
    if (actual) lineas.push(actual);
    return lineas.length ? lineas : ['—'];
  }

  function dibujarEncabezado(doc, continuacion) {
    doc.setFillColor(...COLOR.azul);
    doc.rect(0, 0, ANCHO, 27, 'F');
    doc.setFillColor(...COLOR.amarillo);
    doc.rect(0, 27, ANCHO, 2, 'F');
    doc.setFillColor(...COLOR.rojo);
    doc.rect(0, 29, ANCHO, 1.2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text('SISALUD Guárico', MARGEN, 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(220, 227, 245);
    doc.text('Sistema de Información de Salud - Gobernación del Estado Guárico', MARGEN, 17.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...COLOR.azul);
    doc.text(
      continuacion ? 'Constancia de Vacunación (continuación)' : 'Constancia de Vacunación',
      MARGEN,
      41
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.gris);
    doc.text('Historial completo de vacunas aplicadas', MARGEN, 47.5);

    return 53;
  }

  function dibujarPaciente(doc, paciente, totalVacunas, y) {
    const alto = 30;
    doc.setFillColor(...COLOR.grisClaro);
    doc.setDrawColor(...COLOR.borde);
    doc.setLineWidth(0.2);
    doc.roundedRect(MARGEN, y, ANCHO_UTIL, alto, 2, 2, 'FD');

    const columnaDerecha = MARGEN + 95;
    const etiqueta = (texto, x, filaY) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLOR.gris);
      doc.text(texto, x, filaY);
    };
    const valor = (texto, x, filaY, ancho) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...COLOR.texto);
      doc.text(ajustarTexto(doc, texto, ancho), x, filaY);
    };

    etiqueta('PACIENTE', MARGEN + 4, y + 6);
    valor(paciente.nombres || '—', MARGEN + 4, y + 10, 86);

    etiqueta('CÉDULA', columnaDerecha, y + 6);
    valor(paciente.cedula || '—', columnaDerecha, y + 10, 60);

    etiqueta('NACIMIENTO', MARGEN + 4, y + 16.5);
    valor(fmtFecha(paciente.fechaNacimiento), MARGEN + 4, y + 20.5, 60);

    etiqueta('EDAD / SEXO', columnaDerecha, y + 16.5);
    valor(`${textoEdad(paciente.fechaNacimiento)} / ${paciente.sexo || '—'}`, columnaDerecha, y + 20.5, 60);

    etiqueta('FECHA DE EMISIÓN', MARGEN + 4, y + 27);
    valor(fechaEmision(), MARGEN + 4, y + 29.7, 60);

    etiqueta('VACUNAS REGISTRADAS', columnaDerecha, y + 27);
    valor(String(totalVacunas), columnaDerecha, y + 29.7, 60);
  }

  function dibujarCabeceraTabla(doc, y) {
    doc.setFillColor(...COLOR.azul);
    doc.rect(MARGEN, y, ANCHO_UTIL, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);

    let x = MARGEN;
    COLUMNAS.forEach((columna) => {
      doc.text(columna.label.toUpperCase(), x + 1.5, y + 5.3);
      x += columna.ancho;
    });

    return y + 8;
  }

  function altoFila(doc, fila) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    let maxLineas = 1;
    COLUMNAS.forEach((columna) => {
      const valor = columna.key === 'estado' ? fila.estado : (fila[columna.key] || '—');
      maxLineas = Math.max(maxLineas, dividirTexto(doc, valor, columna.ancho - 3).length);
    });
    return Math.max(7, maxLineas * 3.6 + 3);
  }

  function dibujarFila(doc, fila, y, alterna) {
    const alto = altoFila(doc, fila);
    if (alterna) {
      doc.setFillColor(...COLOR.grisClaro);
      doc.rect(MARGEN, y, ANCHO_UTIL, alto, 'F');
    }

    doc.setDrawColor(...COLOR.borde);
    doc.setLineWidth(0.15);
    doc.line(MARGEN, y + alto, MARGEN + ANCHO_UTIL, y + alto);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);

    let x = MARGEN;
    COLUMNAS.forEach((columna) => {
      const valor = columna.key === 'estado' ? fila.estado : (fila[columna.key] || '—');
      const lineas = dividirTexto(doc, valor, columna.ancho - 3);

      if (columna.key === 'estado') {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(...(fila.estado === 'Validado' ? COLOR.ok : COLOR.pendiente));
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(...COLOR.texto);
      }

      lineas.forEach((linea, indice) => {
        doc.text(linea, x + 1.5, y + 4 + indice * 3.6);
      });
      x += columna.ancho;
    });

    return alto;
  }

  function dibujarPie(doc) {
    const totalPaginas = doc.internal.getNumberOfPages();
    const emitido = fechaEmision();

    for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
      doc.setPage(pagina);
      doc.setDrawColor(...COLOR.borde);
      doc.setLineWidth(0.2);
      doc.line(MARGEN, ALTO - 18, ANCHO - MARGEN, ALTO - 18);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...COLOR.gris);
      doc.text('Documento generado por el prototipo SISALUD Guárico. No es un documento oficial.', MARGEN, ALTO - 12.5);
      doc.text(`Emitido: ${emitido}`, MARGEN, ALTO - 8.5);
      doc.text(`Página ${pagina} de ${totalPaginas}`, ANCHO - MARGEN, ALTO - 8.5, { align: 'right' });
    }
  }

  // Devuelve el PDF construido para poder reutilizarlo en el futuro envío
  // por correo desde el backend.
  function construirPDF(registros) {
    if (!window.jspdf || typeof window.jspdf.jsPDF !== 'function') {
      throw new Error('No se pudo cargar la librería para generar el PDF.');
    }

    const lista = (Array.isArray(registros) ? registros : [registros]).filter(Boolean);
    if (!lista.length) throw new Error('No hay registros para generar la constancia.');

    const paciente = lista.find((registro) => registro.nombres || registro.primerNombre) || lista[0];
    const aplicaciones = [];

    lista.forEach((registro) => {
      const centro = centroDe(registro);
      const fecha = registro.fechaAplicacion || '';
      const estado = estadoDe(registro);
      aplicacionesDe(registro).forEach((aplicacion) => {
        aplicaciones.push({ ...aplicacion, fecha, centro, estado });
      });
    });

    if (!aplicaciones.length) {
      throw new Error('El paciente no tiene vacunas registradas.');
    }

    aplicaciones.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

    let y = dibujarEncabezado(doc, false);
    dibujarPaciente(doc, paciente, aplicaciones.length, y);
    y += 36;

    y = dibujarCabeceraTabla(doc, y);
    let alterna = false;

    aplicaciones.forEach((fila) => {
      const alto = altoFila(doc, fila);
      if (y + alto > ALTO - 22) {
        doc.addPage();
        y = dibujarEncabezado(doc, true) + 6;
        y = dibujarCabeceraTabla(doc, y);
        alterna = false;
      }
      y += dibujarFila(doc, fila, y, alterna);
      alterna = !alterna;
    });

    dibujarPie(doc);

    return {
      doc,
      nombre: nombreArchivo(paciente.cedula),
      paciente,
      aplicaciones
    };
  }

  function descargar(registros) {
    const { doc, nombre } = construirPDF(registros);
    doc.save(nombre);
    return nombre;
  }

  window.SISALUD_PDF = {
    construirPDF,
    descargar,
    aplicacionesDe,
    centroDe,
    validadoDe,
    estadoDe,
    fmtFecha,
    textoEdad
  };
})();
