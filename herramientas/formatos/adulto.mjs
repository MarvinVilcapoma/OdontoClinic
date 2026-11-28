// Historia clínica del adulto (F01-PROD-01): 10 hojas.
import { Formato, ar, edad, fe, ho, mu, nu, op, sn, tb, te, ti, tx } from './campos.mjs';
import { EN } from './plantilla.mjs';

export function adulto(s, anterior) {
  const f = new Formato({
    id: 'adulto',
    nombre: 'Historia clínica del adulto',
    tituloPdf: 'HISTORIA CLÍNICA DEL ADULTO',
    detalle: 'Anamnesis, antecedentes, examen clínico, odontograma, diagnóstico, plan de tratamiento, plan de citas y evolución',
    codigo: 'F01-PROD-01',
    paginas: 10,
  });
  const C = (k, pad) => s.CAJA(k, pad);
  const A = (p, t, o) => s.A(p, t, o);
  const U = (...ks) => s.UNION(...ks);
  const y = (p, t, o) => A(p, t, o).it.y;
  /** Casilla dibujada a la izquierda de una etiqueta (exámenes auxiliares). */
  const izq = (k) => { const g = s.geo(k); return [g.p, +(g.x - 23.3).toFixed(1), +(g.y - 10.2).toFixed(1), 11.6, 11.2]; };

  // ── Hoja 1 ────────────────────────────────────────────────────────────────
  f.seccion('apertura', 'Datos de la historia', { pagina: 1 }, [
    fe('fecha_registro', 'Fecha de registro', EN(1, 471, 77, 88), { req: true }),
    ho('hora_registro', 'Hora', EN(1, 471, 93.6, 88)),
    tx('operador', 'Operador', null, { req: true }),
    op('tipo', 'Tipo de HC', [
      ['integral', 'Tratamiento integral', U(A(1, 'TTo.', { n: 0 }), A(1, 'Integral')), 'Integral'],
      ['especifico', 'Tratamiento específico', U(A(1, 'TTo.', { n: 1 }), A(1, 'Específico')), 'Específico'],
    ], { req: true }),
  ]);
  f.texto('{hc}', EN(1, 471, 53, 88));

  f.seccion('filiacion', '1.1 Filiación', { grupo: '1. Anamnesis', pagina: 1 }, [
    tx('apellidos', 'Apellidos', s.TR(1, 'Apellidos:', { hasta: 304 }), { req: true }),
    tx('nombres', 'Nombres', s.TR(1, 'Nombres:', { hasta: 546 }), { req: true }),
    tx('dni', 'DNI / documento de identidad', null, { req: true, ph: '8 dígitos o N° de carné de extranjería' }),
    fe('fecha_nacimiento', 'Fecha de nacimiento', null, {
      req: true,
      partes: [EN(1, 196, 191, 20), EN(1, 220, 191, 20), EN(1, 244, 191, 26)],
    }),
    edad(),
    op('sexo', 'Sexo', [['M', 'Masculino', C(A(1, 'M', { exacto: true, y: 177.4 }), 3), 'M'], ['F', 'Femenino', C(A(1, 'F', { exacto: true, y: 177.4 }), 3), 'F']], { req: true }),
    op('estado_civil', 'Estado civil', ['S|Soltero', 'C|Casado', 'D|Divorciado', 'V|Viudo', 'CO|Conviviente'].map((o) => {
      const [id, texto] = o.split('|');
      return [id, texto, C(A(1, id, { exacto: true, y: 177.4 }), 2.6), id];
    })),
    tx('religion', 'Religión', s.TR(1, 'Religión:', { hasta: 547 })),
    tx('lugar_nacimiento', 'Lugar de nacimiento', s.TR(1, 'Lugar de nacimiento:', { hasta: 372 })),
    tx('procedencia', 'Procedencia', s.TR(1, 'Procedencia:', { hasta: 547 })),
    op('grado_instruccion', 'Grado de instrucción', [
      ['primaria', 'Primaria', C(A(1, 'primaria'))], ['secundaria', 'Secundaria', C(A(1, 'secundaria'))], ['superior', 'Superior', C(A(1, 'Superior'))],
    ]),
    tx('ocupacion', 'Ocupación', s.TR(1, 'Ocupación:', { hasta: 547 })),
    ti('Domicilio'),
    tx('domicilio', 'Calle / avenida', EN(1, 112, 252, 118)),
    tx('domicilio_lote', 'Lote N°', EN(1, 234, 252, 54)),
    tx('domicilio_urbanizacion', 'Urbanización', EN(1, 290, 252, 122)),
    tx('domicilio_distrito', 'Distrito', EN(1, 415, 252, 132)),
    te('telefono_casa', 'Teléfono de casa', s.TR(1, 'Casa:', { hasta: 211 })),
    te('celular', 'Celular', s.TR(1, 'Celular:', { hasta: 310 })),
    tx('correo', 'Correo electrónico', s.TR(1, 'Correo electrónico:', { hasta: 547 }), { tipo: 'correo' }),
    ti('Apoderado o responsable'),
    tx('apoderado', 'Nombre y apellido del apoderado o responsable', s.TR(1, 'Nombre y apellido del apoderado o responsable:', { hasta: 547 }), { ancho: 'completo' }),
    tx('apoderado_direccion', 'Dirección del apoderado', EN(1, 113, 318.5, 432), { ancho: 'completo' }),
    te('apoderado_telefono', 'Teléfono del apoderado', s.TR(1, 'Teléfono', { exacto: true, hasta: 547 })),
  ]);

  f.seccion('motivo', '1.2 Motivo de consulta', { grupo: '1. Anamnesis', pagina: 1 }, [
    ar('motivo', 'Motivo de consulta', EN(1, 78, 395, 466), { req: true, lineas: 2, dy: 11 }),
    tx('tiempo_enfermedad', 'Tiempo de enfermedad', s.TR(1, 'Tiempo de Enfermedad:', { hasta: 545 })),
    op('forma_inicio', 'Forma de inicio', [['brusco', 'Brusco', C(A(1, 'Brusco'))], ['insidioso', 'Insidioso', C(A(1, 'Insidioso'))]]),
    op('evolucion', 'Evolución', [
      ['progresivo', 'Progresivo', C(A(1, 'Progresivo'))], ['estacionario', 'Estacionario', C(A(1, 'Estacionario'))], ['episodico', 'Episódico', C(A(1, 'Episódico'))],
    ]),
    tx('signos_sintomas', 'Signos y síntomas principales', s.TR(1, 'Signos y síntomas principales:', { hasta: 545 }), { ancho: 'completo', t: 8 }),
  ]);

  f.seccion('enfermedad_actual', '1.3 Enfermedad actual', { grupo: '1. Anamnesis', pagina: 1 }, [
    ar('relato', 'Enfermedad actual', EN(1, 78, 526, 466), { lineas: 2, dy: 11 }),
  ]);

  f.seccion('ant_generales', '1.4.1 Antecedentes generales', { grupo: '1.4 Antecedentes', pagina: 1 }, [
    mu('generales', 'Generales', [
      ['no_refiere', 'No refiere antecedentes de consideración', U(A(1, 'No refiere'), A(1, 'antecedentes', { y: 635.8 }), A(1, 'consideración', { y: 657.6 }))],
      ['vivienda_noble', 'Vivienda de material noble', C(A(1, 'noble'))],
      ['vivienda_rustico', 'Vivienda de material rústico', C(A(1, 'rústico'))],
      ['luz', 'Servicio de luz', C(A(1, 'Luz'))],
      ['agua', 'Agua potable', C(A(1, 'Agua potable'))],
    ]),
    op('mascotas', 'Mascotas', [['si', 'Sí', C(A(1, 'si', { exacto: true, y: 640.1 }), 3)], ['no', 'No', C(A(1, 'no', { exacto: true, y: 640.1 }), 3)]]),
    mu('habitos', 'Hábitos', [
      ['fuma', 'Fuma', C(A(1, 'fuma'))],
      ['onicofagia', 'Onicofagia', C(A(1, 'onicofagia'))],
      ['succion_digital', 'Succión digital', U(A(1, 'Succión'), A(1, 'digital', { y: 680.4 }))],
      ['rechinamiento', 'Rechinamiento de dientes', U(A(1, 'Rechinamiento'), A(1, 'de dientes'))],
      ['automedicacion', 'Automedicación', C(A(1, 'automedicación'))],
      ['farmacodependencia', 'Fármaco-dependencia', U(A(1, 'Fármaco-'), A(1, 'dependencia'))],
    ]),
    mu('visitas', 'Visitas periódicas al dentista', [
      ['no_visita', 'No visita al dentista', U(A(1, 'No visita'), A(1, 'dentista', { cerca: [162, 723] }))],
      ['protesis', 'Portador de prótesis', U(A(1, 'Portador de'), A(1, 'prótesis'))],
      ['sangrado', 'Sangrado al cepillado', U(A(1, 'Sangrado al'), A(1, 'cepillado'))],
      ['cepilla_ingesta', 'Se cepilla después de cada ingesta', U(A(1, 'Se cepilla', { cerca: [332, 701] }), A(1, 'cada ingesta'))],
      ['cepilla_menos_2', 'Se cepilla menos de 2 veces al día', U(A(1, 'Se cepilla', { cerca: [403, 701] }), A(1, 'veces /día'))],
      ['instruccion', 'Ha recibido instrucción de salud bucal', U(A(1, 'Ha recibido'), A(1, 'instrucción de salud'), A(1, 'bucal', { y: 723.4 }))],
    ]),
    ar('ampliacion', 'Ampliación', EN(1, 156, 744, 390), { lineas: 2, dy: 10, t: 8 }),
  ]);

  // ── Hoja 2 ────────────────────────────────────────────────────────────────
  const fis = (t, o) => A(2, t, { zona: [100, 250], ...o });
  f.seccion('ant_fisiologicos', '1.4.2 Antecedentes fisiológicos', { grupo: '1.4 Antecedentes', pagina: 2 }, [
    mu('fisiologicos', 'Fisiológicos', [
      ['no_refiere', 'No refiere antecedentes de consideración', U(fis('No refiere'), fis('antecedentes de'), fis('consideración'))],
      ['hipertension', 'Hipertensión', C(fis('Hipertensión'))],
      ['hipotension', 'Hipotensión', C(fis('Hipotensión'))],
      ['taquicardias', 'Taquicardias', C(fis('taquicardias'))],
      ['desmayos', 'Desmayos', C(fis('Desmayos'))],
      ['convulsiones', 'Convulsiones', C(fis('convulsiones'))],
      ['nauseas', 'Náuseas / vómitos', C(fis('Nauseas/Vómitos'))],
      ['diarreas', 'Diarreas', C(fis('diarreas'))],
      ['estrenimiento', 'Estreñimiento', C(fis('estreñimiento'))],
      ['astenia', 'Astenia', C(fis('Astenia'))],
      ['insomnio', 'Insomnio', C(fis('insomnio'))],
      ['sangrado_menstruacion', 'Sangrado profuso en menstruación', U(fis('Sangrado'), fis('profuso en'), fis('menstruación'))],
      ['migrana', 'Migraña', C(fis('Migraña'))],
      ['respiracion_bucal', 'Respiración bucal', U(fis('Respiración'), fis('bucal'))],
      ['colicos', 'Cólicos frecuentes', U(fis('Cólicos'), fis('frecuentes'))],
      ['ardor', 'Ardor estomacal', U(fis('Ardor'), fis('estomacal'))],
      ['incontinencia', 'Incontinencia urinaria', U(fis('Incontinencia'), fis('urinaria'))],
      ['menopausia', 'Menopausia', C(fis('menopausia'))],
      ['tos', 'Tos frecuente', C(fis('Tos frecuente'))],
      ['gestacion', 'Gestación', C(fis('Gestación'))],
      ['lactancia', 'Lactancia', C(fis('lactancia'))],
      ['perdida_peso', 'Pérdida de peso', U(fis('Pérdida de'), fis('peso', { cerca: [228, 194] }))],
      ['calambres', 'Calambres', C(fis('calambres'))],
      ['polidipsia', 'Polidipsia, polifagia, poliuria', U(fis('Polidipsia'), fis('Polifagia'), fis('poliuria'))],
      ['heridas', 'Heridas que no cicatrizan', U(fis('Heridas que no'), fis('cicatrizan'))],
      ['sudores', 'Sudores nocturnos', C(fis('Sudores nocturnos'))],
    ]),
    tx('trimestre', 'Trimestre de gestación', s.TR(2, 'Trimestre', { dx: 1, hasta: 148 }), { t: 8 }),
    tx('otros', 'Otros', EN(2, 150, 217, 395), { ancho: 'completo' }),
    tx('ampliacion', 'Ampliación', EN(2, 150, 238, 395), { ancho: 'completo' }),
  ]);

  const patologicos = (id, titulo, zona, listas) => {
    const P = (t, o) => A(2, t, { zona, ...o });
    f.seccion(id, titulo, { grupo: '1.4 Antecedentes', pagina: 2 }, [
      mu('patologicos', 'Antecedentes', listas(P)),
      tx('tumor', 'Tumor (detalle)', s.TR(2, 'Tumor', { zona, dx: 1, hasta: 205 }), { t: 7.5 }),
      tx('quistes', 'Quistes (detalle)', s.TR(2, 'Quistes', { zona, dx: 1, hasta: 140 }), { t: 7.5 }),
      tx('otros', 'Otros', s.TR(2, 'Otros:', { zona, hasta: 505 }), { ancho: 'completo' }),
      ar('ampliacion', 'Ampliación', EN(2, 508, zona[0] + 22, 48), { lineas: 8, dy: 9.5, t: 7 }),
    ]);
  };
  patologicos('ant_personales', '1.4.3.1 Patológicos personales', [300, 410], (P) => [
    ['no_refiere', 'No refiere antecedentes de consideración', U(P('No refiere'), P('antecedentes'), P('consideración'))],
    ['nacido_termino', 'Nacido a término', U(P('Nacido a'), P('termino'))],
    ['parto_eutocico', 'Parto eutócico', C(P('eutócico'))],
    ['parto_distocico', 'Parto distócico', C(P('distócico'))],
    ['alergias', 'Alergias', C(P('alergias'))],
    ['anemia', 'Anemia', C(P('anemia'))],
    ['diabetes', 'Diabetes', C(P('diabetes'))],
    ['tuberculosis', 'Tuberculosis', C(P('tuberculosis'))],
    ['arteriosclerosis', 'Arteriosclerosis', C(P('arteriosclerosis'))],
    ['epilepsia', 'Epilepsia', C(P('epilepsia'))],
    ['artritis', 'Artritis', C(P('artritis'))],
    ['hepatitis', 'Hepatitis', C(P('Hepatitis'))],
    ['discrasias', 'Discrasias sanguíneas', U(P('Discrasias'), P('sanguíneas'))],
    ['labio_paladar', 'Labio / paladar hendido', U(P('Labio/paladar'), P('hendido'))],
    ['tumor', 'Tumor', C(P('Tumor'))],
    ['ets', 'ETS', C(P('ETS'))],
    ['cardiovasculares', 'Enf. cardiovasculares', U(P('Enf.', { cerca: [272, 377] }), P('cardiovasculares'))],
    ['gastrointestinales', 'Enf. gastrointestinales', U(P('Enf.', { cerca: [346, 377] }), P('gastrointestinales'))],
    ['trastornos_mentales', 'Trastornos mentales', U(P('Trastornos'), P('mentales'))],
    ['intervenciones', 'Intervenciones quirúrgicas', U(P('Intervenciones'), P('quirúrgicas'))],
    ['quistes', 'Quistes', C(P('Quistes'))],
    ['cancer', 'Cáncer', C(P('cáncer'))],
    ['obesidad', 'Obesidad', C(P('obesidad'))],
    ['renales', 'Enf. renales', C(P('Enf. renales'))],
  ]);
  patologicos('ant_familiares', '1.4.3.2 Patológicos familiares', [465, 560], (P) => [
    ['no_refiere', 'No refiere antecedentes de consideración', U(P('No refiere'), P('antecedentes'), P('consideración'))],
    ['epilepsia', 'Epilepsia', C(P('Epilepsia'))],
    ['renal', 'Enf. renal', C(P('Enf. renal', { cerca: [206, 472] }))],
    ['alergias', 'Alergias', C(P('alergias'))],
    ['anemia', 'Anemia', C(P('anemia'))],
    ['diabetes', 'Diabetes', C(P('diabetes'))],
    ['tuberculosis', 'Tuberculosis', C(P('tuberculosis'))],
    ['arteriosclerosis', 'Arteriosclerosis', U(P('arteriosclerosi'), P('s', { exacto: true, cerca: [165, 501] }))],
    ['artritis', 'Artritis', C(P('artritis'))],
    ['hepatitis', 'Hepatitis', C(P('Hepatitis'))],
    ['discrasias', 'Discrasias sanguíneas', U(P('Discrasias'), P('sanguíneas'))],
    ['labio_paladar', 'Labio / paladar hendido', U(P('Labio/palad'), P('ar hendido'))],
    ['tumor', 'Tumor', C(P('Tumor'))],
    ['bulimia', 'Bulimia', C(P('Bulimia'))],
    ['cardiovasculares', 'Enf. cardiovasculares', U(P('Enf.', { cerca: [253, 519] }), P('cardiovasculare'), P('s', { exacto: true, cerca: [253, 541] }))],
    ['gastrointestinales', 'Enf. gastrointestinales', U(P('Enf.', { cerca: [347, 519] }), P('gastrointestinal'), P('es', { exacto: true }))],
    ['trastornos_mentales', 'Trastornos mentales', U(P('Trastornos'), P('mentales'))],
    ['intervenciones', 'Intervenciones quirúrgicas', U(P('Intervencio'), P('nes', { exacto: true }), P('quirúrgicas'))],
    ['quistes', 'Quistes', C(P('Quistes'))],
    ['cancer', 'Cáncer', C(P('Cáncer'))],
    ['obesidad', 'Obesidad', C(P('obesidad'))],
    ['renales', 'Enf. renales', C(P('Enf. renales'))],
  ]);

  f.seccion('examen_general', '2.1 Examen clínico general', { grupo: '2. Examen clínico', pagina: 2 }, [
    op('ectoscopia', 'Ectoscopía', ['ABEG', 'AMEG', 'AREG', 'LOTEP'].map((o) => [o.toLowerCase(), o, C(A(2, o))])),
    op('tipo_morfologico', 'Tipo morfológico', [
      ['atletico', 'Atlético', C(A(2, 'Atlético'))], ['leptosomico', 'Leptosómico', C(A(2, 'Leptosómico'))], ['picnico', 'Pícnico', C(A(2, 'pícnico'))],
    ]),
    nu('peso', 'Peso (kg)', EN(2, 494, 685, 26), { t: 8 }),
    nu('talla', 'Talla (m)', EN(2, 497, 719, 30), { t: 8 }),
    tx('presion_arterial', 'Presión arterial (mmHg)', EN(2, 164, 743.5, 33), { t: 8, ph: '120/80' }),
    nu('pulso', 'Pulso (pul/min)', EN(2, 238, 740.5, 36), { t: 8 }),
    nu('temperatura', 'Temperatura (°C)', EN(2, 328, 743.5, 55), { t: 8 }),
    nu('frecuencia_respiratoria', 'Frecuencia respiratoria (resp/min)', EN(2, 489, 730.5, 33), { t: 8 }),
  ]);

  // ── Hoja 3 ────────────────────────────────────────────────────────────────
  const fila3 = (id, label, etiqueta, derecha) => tx(id, label, EN(3, derecha ? 394 : 139, y(3, etiqueta, { exacto: true }), derecha ? 146 : 168));
  f.seccion('extraoral', '2.2.1 Examen extraoral', { grupo: '2.2 Examen clínico estomatológico', pagina: 3 }, [
    fila3('craneo', 'Cráneo', 'cráneo'), fila3('cara', 'Cara', 'cara', true),
    fila3('facies', 'Facies', 'facies'), fila3('simetria', 'Simetría', 'simetría', true),
    fila3('piel', 'Piel', 'piel'), fila3('cuello', 'Cuello', 'Cuello', true),
    fila3('labios', 'Labios', 'labios'), fila3('atm', 'ATM', 'atm', true),
    fila3('ganglios', 'Ganglios', 'ganglios'), fila3('apertura_bucal', 'Apertura bucal', 'Apertura bucal', true),
  ]);

  f.seccion('ihos', 'IHOS (índice de higiene oral simplificado)', { grupo: '2.2.2 Examen intraoral', pagina: 3 }, [
    nu('d16', 'Pieza 1.6', EN(3, 181, 324, 46)), nu('d11', 'Pieza 1.1', EN(3, 257, 324, 46)), nu('d26', 'Pieza 2.6', EN(3, 333, 324, 46)),
    nu('d46', 'Pieza 4.6', EN(3, 181, 345, 46)), nu('d31', 'Pieza 3.1', EN(3, 257, 345, 46)), nu('d36', 'Pieza 3.6', EN(3, 333, 345, 46)),
    nu('promedio', 'Promedio', s.TR(3, 'Promedio:', { dx: 2, hasta: 330 }), { tapar: true }),
    op('estado', 'Higiene', [
      ['bueno', 'Bueno', [3, 492, 315, 24, 12]], ['regular', 'Regular', [3, 492, 336, 24, 12]], ['malo', 'Malo', [3, 492, 357, 24, 12]],
    ], { marca: 'x' }),
  ]);

  const io = (id, label, etiqueta, derecha) => tx(id, label, EN(3, derecha ? 416 : 193, y(3, etiqueta), derecha ? 124 : 124));
  const siNo3 = (yy, x1, x2) => [C(A(3, 'si', { exacto: true, y: yy, x: x1 }), 3), C(A(3, 'no', { exacto: true, y: yy, x: x2 }), 3)];
  f.seccion('intraoral', '2.2.2 Examen intraoral', { grupo: '2.2.2 Examen intraoral', pagina: 3 }, [
    io('carrillos', 'Carrillos', 'Carrillos'), io('surco_vestibular', 'Surco vestibular', 'Surco vestibular', true),
    io('paladar_duro', 'Paladar duro', 'Paladar duro'), io('paladar_blando', 'Paladar blando', 'Paladar blando', true),
    io('orofaringe', 'Orofaringe', 'Orofaringe'), io('lengua', 'Lengua', 'Lengua', true),
    io('piso_boca', 'Piso de boca', 'Piso de boca'), io('encias', 'Encías', 'Encías', true),
    io('glandulas', 'Glándulas salivales', 'Glándulas salivales'), io('saliva', 'Saliva', 'Saliva', true),
    op('frenillo', 'Frenillo', [['corto', 'Corto', C(A(3, 'corto'))], ['medio', 'Medio', C(A(3, 'medio'))], ['largo', 'Largo', C(A(3, 'largo'))]]),
    io('mucosa', 'Mucosa bucal', 'Mucosa bucal', true),
    op('halitosis', 'Halitosis', [['si', 'Sí', siNo3(545, [200, 240], [270, 300])[0]], ['no', 'No', siNo3(545, [200, 240], [270, 300])[1]]], { ancho: 'normal' }),
    op('movilidad', 'Movilidad dental', [['si', 'Sí', siNo3(565, [200, 240], [270, 300])[0]], ['no', 'No', siNo3(565, [200, 240], [270, 300])[1]]], { ancho: 'normal' }),
    op('dientes_sensibles', 'Dientes sensibles', [['si', 'Sí', siNo3(545, [430, 460], [495, 520])[0]], ['no', 'No', siNo3(545, [430, 460], [495, 520])[1]]], { ancho: 'normal' }),
    tx('piezas_sensibles', 'Piezas sensibles', s.TR(3, 'Piezas:', { hasta: 540 })),
    ar('observaciones', 'Observaciones', EN(3, 193, 590, 346), { lineas: 2, dy: 12 }),
  ]);

  // ── Hoja 4: odontograma ───────────────────────────────────────────────────
  const odo = anterior.secciones.find((x) => x.tipo === 'odontograma');
  f.seccion('odontograma', 'Odontograma', { pagina: 4, tipo: 'odontograma', denticion: odo?.denticion, hallazgos: odo?.hallazgos });
  const esp = s.geo(A(4, 'Especificaciones:'));
  f.mapa.campos['odontograma.especificaciones'] = { en: EN(4, 85, 594, 466), sangria: +(esp.w + 4).toFixed(1), lineas: 3, dy: 15.7, t: 8.5 };
  f.mapa.campos['odontograma.observaciones'] = { en: EN(4, 85, 656, 466), lineas: 3, dy: 16, t: 8.5 };
  f.texto('{fecha_registro}', EN(4, 447, 145, 58), { tapar: true, t: 8 });

  // ── Hoja 5 ────────────────────────────────────────────────────────────────
  f.seccion('diag_presuntivo', '3. Diagnóstico presuntivo', { pagina: 5 }, [
    tb('presuntivo', 'Diagnóstico presuntivo', [['diagnostico', 'Diagnóstico', 'texto', [117, 432]]],
      s.FILAS(5, { x: [85, 100], zona: [95, 240] }), { filaNombre: 'diagnóstico' }),
  ]);

  f.seccion('examenes_auxiliares', '4. Exámenes auxiliares', { pagina: 5 }, [
    mu('imagenologico', '4.1 Examen imagenológico', [
      ['panoramica', 'Panorámica', izq(A(5, 'Panorámica'))],
      ['seriada', 'Seriada / periapical', izq(A(5, 'Seriada / Periapical'))],
      ['oclusal', 'Oclusal', izq(A(5, 'Oclusal'))],
      ['lateral_craneo', 'Lateral de cráneo', izq(A(5, 'Lateral de cráneo'))],
      ['otros', 'Otros', izq(A(5, 'Otros', { y: 310 }))],
    ], { marca: 'x' }),
    tx('imagenologico_otros', 'Otro examen imagenológico', s.TR(5, 'Otros', { y: 310, hasta: 460 })),
    mu('laboratorio', '4.2 Exámenes de laboratorio', [
      ['hemograma', 'Hemograma', izq(A(5, 'Hemograma'))],
      ['coagulacion', 'T. coagulación', izq(A(5, 'T. coagulación'))],
      ['sangria', 'T. sangría', izq(A(5, 't. sangría'))],
      ['anti_hiv', 'Anti HIV', izq(A(5, 'Anti HIV'))],
      ['otros', 'Otros', izq(A(5, 'Otros', { y: 409 }))],
    ], { marca: 'x' }),
    tx('laboratorio_otros', 'Otro examen de laboratorio', s.TR(5, 'Otros', { y: 409, hasta: 460 })),
  ]);

  f.seccion('informe_rx', '5. Informe radiográfico', { pagina: 5 }, [
    tx('tipo_1', 'Tipo de radiografía (hoja 5)', s.TR(5, 'Indicar tipo de radiografía:', { hasta: 530 }), { ancho: 'completo' }),
    tb('informe_1', 'Informe', [['detalle', 'Detalle', 'texto', [125, 404]]], s.FILAS(5, { x: [88, 100], zona: [525, 730] }), { filaNombre: 'renglón', t: 8.5 }),
    tx('tipo_2', 'Tipo de radiografía (hoja 6)', s.TR(6, 'Indicar tipo de radiografía:', { hasta: 530 }), { ancho: 'completo' }),
    tb('informe_2', 'Informe', [['detalle', 'Detalle', 'texto', [125, 404]]], s.FILAS(6, { x: [88, 100], zona: [95, 410] }), { filaNombre: 'renglón', t: 8.5 }),
  ]);

  // ── Hoja 6 ────────────────────────────────────────────────────────────────
  const rom = (t, x, yy) => C(A(6, t, { exacto: true, cerca: [x, yy] }), 2.5);
  const asa = (x1, y1, num, x2, y2) => U(A(6, 'ASA', { exacto: true, cerca: [x1, y1] }), A(6, num, { exacto: true, cerca: [x2, y2] }));
  f.seccion('diag_definitivo', '6. Diagnóstico definitivo', { pagina: 6 }, [
    tb('definitivo', 'Diagnóstico definitivo', [
      ['diagnostico', 'Diagnóstico', 'texto', [105, 290], 4], ['cie10', 'CIE-10', 'texto', [494, 52], 1],
    ], s.FILAS(6, { x: [80, 92], zona: [475, 650], patron: /^\d+\.$/ }), { filaNombre: 'diagnóstico' }),
    op('riesgo_estomatologico', '6. Riesgo estomatológico', [
      ['I', 'I', rom('I', 172, 682)], ['II', 'II', rom('II', 198, 682)], ['III', 'III', rom('III', 169, 714)], ['IV', 'IV', rom('IV', 196, 714)],
    ]),
    op('riesgo_quirurgico', '7. Riesgo quirúrgico', [
      ['asa1', 'ASA I', asa(302, 682, 'I', 309, 695)], ['asa2', 'ASA II', asa(337, 682, 'II', 344, 695)],
      ['asa3', 'ASA III', asa(372, 682, 'III', 377, 695)], ['asa4', 'ASA IV', asa(308, 714, 'IV', 313, 727)],
      ['asa5', 'ASA V', asa(362, 714, 'V', 368, 727)],
    ]),
    op('pronostico', '8. Pronóstico', [
      ['bueno', 'Bueno', [6, 464, 693, 13, 37]], ['regular', 'Regular', [6, 494, 684, 13, 46]], ['malo', 'Malo', [6, 524, 698, 13, 33]],
    ]),
  ]);

  // ── Hoja 7 ────────────────────────────────────────────────────────────────
  f.seccion('plan_tratamiento', '7. Plan de tratamiento', { pagina: 7 }, [
    tb('tratamiento', 'Tratamiento propuesto por cada diagnóstico definitivo', [
      ['tratamiento', 'Tratamiento', 'texto', [105, 285], 4], ['codigo', 'Cód. TTO', 'texto', [487, 62], 1],
    ], s.FILAS(7, { x: [80, 92], zona: [110, 480], patron: /^\d+\.$/ }), { filaNombre: 'tratamiento' }),
  ]);

  // ── Hoja 8 ────────────────────────────────────────────────────────────────
  f.seccion('plan_citas', 'Plan de citas', { pagina: 8 }, [
    tb('citas', 'Plan de citas', [
      ['fecha', 'Fecha', 'fecha', [124, 58, 1], 1], ['hora', 'Hora', 'hora', [187, 31], 1], ['procedimiento', 'Procedimiento', 'texto', [268, 265], 4],
    ], s.FILAS(8, { x: [250, 270], zona: [120, 740] }), { filaNombre: 'cita', t: 8 }),
  ]);

  // ── Hoja 9: odontograma de evolución (opcional) ──────────────────────────
  f.seccion('odontograma_evolucion', 'Odontogramas de evolución', {
    pagina: 9, tipo: 'odontograma', opcional: true, conFecha: true, multiple: true, denticion: odo?.denticion, hallazgos: odo?.hallazgos,
  });
  const esp9 = s.geo(A(9, 'Especificaciones:'));
  f.mapa.campos['odontograma_evolucion.especificaciones'] = { en: EN(9, 85, y(9, 'Especificaciones:'), 466), sangria: +(esp9.w + 4).toFixed(1), lineas: 3, dy: 15.5, t: 8.5 };
  f.mapa.campos['odontograma_evolucion.observaciones'] = { en: EN(9, 85, y(9, 'Observaciones:') + 15.8, 466), lineas: 3, dy: 15.5, t: 8.5 };
  f.mapa.campos['odontograma_evolucion.fecha'] = { en: EN(9, 425, 113, 58), tapar: true, t: 8 };

  // ── Hoja 10 ───────────────────────────────────────────────────────────────
  const bordes = [205, 252, 299, 343, 390, 434, 481, 526, 572, 620, 664, 711, 755, 802, 847, 893, 940, 985, 1031, 1076, 1123];
  f.seccion('evolucion', 'Hoja de evolución', { pagina: 10 }, [
    tb('evolucion', 'Evolución', [
      ['fecha', 'Fecha', 'fecha', [74, 64], 1], ['evolucion', 'Evolución', 'texto', [144, 229], 4], ['observaciones', 'Observaciones', 'texto', [379, 85], 2],
    ], bordes.map((b) => [10, +(b / 1.6 + 10.5).toFixed(1)]), { filaNombre: 'registro', t: 8, lineas: 2, dy: 9.5 }),
  ]);

  f.seccion('firmas', 'Firmas', {
    pagina: 7,
    tipo: 'firmas',
    firmantes: [
      { id: 'operador', label: 'Firma del operador', requerido: true, quien: 'cualquiera' },
      { id: 'docente', label: 'Firma y sello del docente', detalle: 'Aparece en el odontograma inicial, el plan de tratamiento y el odontograma de evolución (si se llenó).', quien: 'docente' },
    ],
  });
  f.firma('operador', [[7, 92, 369, 150, 34]]);
  f.firma('docente', [[4, 88, 702, 115, 31], [7, 336, 369, 125, 34], [9, 88, 694, 130, 31]]);

  // Pie de cada hoja.
  // El pie usa otra fuente: el fin de cada etiqueta se midió sobre la hoja.
  const pie = (etiqueta, x) => s.PIE([etiqueta], { tras: ':' }).map(([p, , yy]) => [p, x, yy, 330 - x]);
  f.texto('{hc}', pie('N° de historia clínica', 173), { t: 8 });
  f.texto('{paciente}', pie('Nombre del paciente', 173), { t: 8 });
  f.texto('{operador}', pie('Nombre del Operador', 180), { t: 8 });
  return f;
}
