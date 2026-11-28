// Historia clínica del niño (F-PROD-01.02.V1 / F02-PROD-01): 20 hojas.
import { Formato, ar, edad, fe, mu, nu, op, sn, tb, te, ti, tx } from './campos.mjs';
import { EN } from './plantilla.mjs';

export function nino(s, anterior) {
  const f = new Formato({
    id: 'nino',
    nombre: 'Historia clínica del niño',
    tituloPdf: 'HISTORIA CLÍNICA DEL NIÑO',
    detalle: 'Anamnesis por sistemas, examen clínico, odontograma, índices, dieta, riesgo de caries, comportamiento, análisis de modelos, diagnóstico, plan y evolución',
    codigo: 'F-PROD-01.02.V1',
    paginas: 20,
  });
  const A = (p, t, o) => s.A(p, t, o);
  const C = (k, pad) => s.CAJA(k, pad);
  const U = (...ks) => s.UNION(...ks);
  const TR = (p, t, o) => s.TR(p, t, o);
  const SN = (p, t, o) => s.CUADROS(A(p, t, o), 2);
  const Q = (p, t, o) => s.cuadroDe(A(p, t, o));
  const y = (p, t, o) => A(p, t, o).it.y;
  /** Respuesta en varias líneas que empieza junto a la etiqueta (sangría) y sigue desde el margen. */
  const debajo = (p, etiqueta, hasta, o = {}) => {
    const t = TR(p, etiqueta, { hasta });
    return { en: EN(p, 71, t[2], hasta - 71), sangria: +(t[1] - 71).toFixed(1) };
  };
  const arS = (id, label, p, etiqueta, hasta, x = {}) => {
    const d = debajo(p, etiqueta, hasta);
    return ar(id, label, d.en, { lineas: 2, dy: 16.4, sangria: d.sangria, t: 8.5, ...x });
  };

  // ── Hoja 1 ────────────────────────────────────────────────────────────────
  f.seccion('apertura', 'Datos de la historia', { pagina: 1 }, [
    fe('fecha_registro', 'Fecha de registro', TR(1, 'Fecha de registro H.C:', { hasta: 536, dx: -4 }), { req: true, tapar: true }),
    tx('hora_registro', 'Hora', TR(1, 'Hora:', { hasta: 536 }), { tipo: 'hora', tapar: true }),
    tx('operador', 'Nombre del operador', TR(1, 'NONBRE DEL OPERADOR:', { hasta: 536 }), { req: true }),
    op('tipo', 'Tipo de HC', [['integral', 'Tratamiento integral'], ['especifico', 'Tratamiento específico']]),
  ]);
  f.texto('{hc}', TR(1, 'Nº H.C:', { hasta: 536 }), { tapar: true });

  f.seccion('riesgo', 'Riesgo', { pagina: 1 }, [
    tx('sistemico', 'Riesgo sistémico', TR(1, 'SISTÉMICO:', { hasta: 318 })),
    tx('caries', 'Riesgo de caries', TR(1, 'CARIES:', { hasta: 318 })),
  ]);

  f.seccion('filiacion', 'Filiación', { grupo: 'Anamnesis', pagina: 1 }, [
    tx('apellidos', 'Apellidos', null, { req: true }),
    tx('nombres', 'Nombres', null, { req: true }),
    tx('dni', 'DNI / documento de identidad', null, { req: true, ph: '8 dígitos o N° de carné de extranjería' }),
    fe('fecha_nacimiento', 'Fecha de nacimiento', null, { req: true }),
    edad(),
    tx('apelativo', 'Apelativo', TR(1, 'Apelativo:', { hasta: 540 })),
    op('sexo', 'Sexo', [['M', 'Masculino', null, 'Masculino'], ['F', 'Femenino', null, 'Femenino']], { req: true, en: TR(1, 'Sexo:', { hasta: 272 }) }),
    tx('domicilio', 'Domicilio', TR(1, 'Domicilio:', { hasta: 540 }), { ancho: 'completo' }),
    te('celular', 'Teléfono', TR(1, 'Telf.:', { hasta: 171 })),
    tx('colegio', 'Colegio', TR(1, 'Colegio:', { hasta: 361 })),
    tx('grado', 'Grado', TR(1, 'Grado:', { hasta: 485 })),
    nu('hermanos', 'N° de hermanos', TR(1, 'Nº de hermanos:', { hasta: 211 })),
    nu('orden', 'Orden que ocupa', TR(1, 'Orden que ocupa:', { hasta: 300 }), { t: 7 }),
    tx('informante', 'Informante', TR(1, 'Informante:', { hasta: 470 })),
    tx('nombre_padre', 'Nombre del padre', TR(1, 'Nombre del padre:', { hasta: 470 })),
    tx('lugar_nacimiento', 'Lugar de nacimiento', TR(1, 'Lugar de nacimiento:', { hasta: 287 })),
    tx('referencia', 'Referencia', TR(1, 'Referencia:', { hasta: 470 })),
  ]);
  f.texto('{paciente}', TR(1, 'Nombre del paciente:', { hasta: 361 }));
  f.texto('{edad_anios}', TR(1, 'Edad:', { hasta: 125 }));
  f.texto('{edad_meses}', TR(1, 'a', { exacto: true, y: 312.6, hasta: 155 }));

  f.seccion('motivo', 'Motivo de consulta', { grupo: 'Anamnesis', pagina: 1 }, [
    ar('motivo', 'Motivo de consulta', EN(1, 71, 384.5, 466), { req: true, lineas: 4, dy: 10.4, t: 8.5 }),
  ]);

  const G = 'Antecedentes personales';
  f.seccion('gestacion', 'A. En la etapa de gestación', { grupo: G, pagina: 1 }, [
    nu('edad_madre', '1. Edad de la madre', TR(1, 'Edad de la madre:', { hasta: 212 })),
    nu('edad_padre', '1. Edad del padre', TR(1, 'Del padre:')),
    nu('embarazos', '2. ¿Cuántos embarazos ha tenido?', TR(1, '¿Cuántos embarazos ha tenido?')),
    sn('abortos', '3. Abortos', SN(1, 'Abortos')),
    sn('problema', '4. ¿Tuvo algún problema durante el embarazo?', SN(1, '¿Tuvo algún problema durante el embarazo?')),
    tx('problema_cual', '4. ¿Cuál?', TR(1, '¿Cuál?', { desde: A(1, '¿Tuvo algún problema') })),
    tx('momento', '5. ¿En qué momento de la gestación (edad del feto)?', TR(1, 'feto)?'), { ancho: 'completo' }),
    sn('medicamentos', '6. ¿Tomó medicamentos?', SN(1, 'Tomó medicamentos?')),
    tx('medicamentos_cual', '6. ¿Cuáles?', TR(1, 'Tomó medicamentos? si □ no □')),
    sn('vitaminas', '7. ¿Tomó vitaminas?', SN(1, '¿Tomó vitaminas?')),
    tx('vitaminas_cual', '7. ¿Cuáles?', TR(1, 'si □ no □', { y: 549 })),
    sn('fluor', '8. ¿Tomó flúor?', SN(1, '¿Tomó Flúor?')),
    tx('fluor_cual', '8. Detalle', TR(1, 'si □ no □', { y: 559.4 })),
    sn('emocional', '9. ¿Problema emocional?', SN(1, '¿Problema emocional?')),
    tx('emocional_cual', '9. Detalle', TR(1, '¿Problema emocional? si □ no □')),
  ]);

  f.seccion('parto', 'B. Del parto', { grupo: G, pagina: 1 }, [
    op('tipo', '10. Tipo de parto', [['normal', 'Normal'], ['cesarea', 'Cesárea']].map((o, i) => [...o, s.CUADROS(A(1, 'normal'), 2)[i]]), { marca: 'x' }),
    sn('complicaciones', '11. ¿Complicaciones en el parto?', SN(1, '¿Complicaciones en el parto?')),
    tx('complicaciones_cual', '11. ¿Cuál?', TR(1, '¿Cuál?', { desde: A(1, '¿Complicaciones en el parto?') })),
    sn('termino', '12. ¿El parto fue al término?', SN(1, '¿El parto fue al término?')),
    tx('causa', '12. Causa', TR(1, 'Causa:')),
  ]);

  f.seccion('lactancia', 'C. De la lactancia', { grupo: G, pagina: 1 }, [
    sn('amamanto', '13. ¿Amamantó a su hijo(a)?', SN(1, '¿Amamantó Ud. a su hijo (a)?')),
    tx('amamanto_tiempo', '13. ¿Cuánto tiempo?', TR(1, 'tiempo?')),
    tx('amamanto_causa', '13. De no haberlo hecho, ¿por qué causa?', EN(1, 96.5, 693.5, 205), { ancho: 'completo' }),
    sn('biberon', '14. ¿Usó biberón?', SN(1, '14. ¿Usó biberón?')),
    tx('biberon_tiempo', '14. ¿Cuánto tiempo?', TR(1, '¿Cuánto Tiempo?')),
    sn('azucar_biberon', '15. ¿Le puso azúcar al biberón?', SN(1, '¿Le puso azúcar al biberón?')),
    op('destete', '16. ¿En qué forma se realizó el destete?', [['pausada', 'Pausada', Q(1, 'Pausada')], ['subita', 'Súbita', Q(1, 'Súbita')]], { marca: 'x' }),
    op('posicion_madre', '17. ¿En qué posición lo amamantó la madre?', [
      ['acostada', 'Acostada', Q(1, 'Acostada')], ['sentada', 'Sentada', Q(1, '□', { exacto: true, cerca: [348, 487] })],
    ], { marca: 'x' }),
    op('posicion_bebe', '18. ¿Y el bebé?', [['horizontal', 'Horizontal', Q(1, 'Horizontal')], ['semiacostado', 'Semiacostado', Q(1, 'Semiacostado')]], { marca: 'x' }),
  ]);

  f.seccion('salud', 'D. De la salud del niño', { grupo: G, pagina: 1 }, [
    op('salud', '19. ¿Cómo ha sido la salud de su hijo(a)?', [
      ['buena', 'Buena', Q(1, 'Buena')], ['regular', 'Regular', Q(1, 'Regular')], ['mala', 'Mala', Q(1, 'Mala')],
    ], { marca: 'x' }),
    tx('enfermedades', '20. ¿Qué enfermedades específicas de la infancia ha padecido?', TR(1, '(infecto-contagiosas)'), { ancho: 'completo' }),
    tx('enfermedades_otras', '20. Otras', TR(1, 'Otras:')),
    sn('control_medico', '21. ¿Está en control con su médico?', SN(1, '¿Está en control con su médico?')),
    tx('ultima_visita', '22. ¿Cuándo fue la última visita?', TR(1, '¿Cuándo fue la última visita?')),
    tx('motivo_visita', '22. ¿Por qué motivo?', TR(1, '¿Por qué motivo?', { n: 0 })),
    sn('hospitalizacion', '37. ¿Ha sufrido hospitalización?', SN(1, '¿Ha sufrido hospitalización?')),
    tx('hospitalizacion_motivo', '38. ¿Por qué motivo?', TR(1, '¿Por qué motivo?', { n: 1 })),
    tx('hospitalizacion_tiempo', '38. ¿Cuánto tiempo estuvo hospitalizado?', TR(1, '¿Cuánto tiempo estuvo hospitalizado?')),
    sn('accidente', '39. ¿Ha sufrido algún accidente?', SN(1, '¿Ha sufrido algún accidente?')),
    tx('accidente_cual', '39. ¿Cuál?', TR(1, '¿Cuál?', { desde: A(1, '¿Ha sufrido algún accidente?') })),
  ]);

  f.seccion('inmunologico', 'E. Del sistema inmunológico', { grupo: G, pagina: 1 }, [
    sn('reacciones', '41. ¿Ha tenido reacciones alérgicas?', SN(1, '¿Ha tenido reacciones alérgicas?')),
    tx('reacciones_como', '41. ¿Cómo se han manifestado?', TR(1, '¿cómo se han manifestado?')),
    tx('ocasionado', '42. ¿Qué las ha ocasionado?', TR(1, '¿Qué las ha ocasionado?')),
    tx('medicamentos', '42. Medicamentos', TR(1, 'Medicamentos')),
    tx('alimentos', '42. Alimentos', TR(1, 'Alimentos')),
    tx('otros', '42. Otros', TR(1, 'Otros', { exacto: true })),
    sn('asma', '43. ¿Ha tenido asma?', SN(1, '¿Ha tenido asma?')),
    sn('asma_controlada', '44. ¿Está controlada?', SN(1, '¿Está controlada?')),
    sn('alergias_familia', '45. ¿Se han presentado manifestaciones alérgicas en padres o familiares?', SN(2, 'en padres o familiares?')),
    tx('alergias_familia_cuales', '45. ¿Cuáles?', EN(2, 98, 96.5, 144)),
  ]);

  // ── Hoja 2 ────────────────────────────────────────────────────────────────
  const preguntas = (p, lista) => lista.map(([id, label, ancla, o]) => sn(id, label, SN(p, ancla, o)));
  f.seccion('respiratorio', 'F. Del sistema respiratorio', { grupo: G, pagina: 2 }, [
    sn('problemas', '46. ¿Tiene problemas respiratorios?', SN(2, '¿Tiene problemas respiratorios?')),
    tx('problemas_cuales', '46. ¿Cuáles?', TR(2, '¿Cuáles?', { desde: A(2, '¿Tiene problemas respiratorios?') })),
    ...preguntas(2, [
      ['resfria', '47. ¿Se resfría con frecuencia?', '¿Se resfría con frecuencia?'],
      ['bronquitis', '48. ¿Bronquitis a repetición?', '¿Bronquitis a repetición?'],
      ['amigdalas', '49. ¿Amígdalas hipertróficas?', '¿Amígdalas hipertróficas?'],
      ['adenoides', '50. ¿Adenoides hipertróficas?', '¿Adenoides hipertróficas?'],
      ['ronquidos', '51. ¿Presenta ronquidos?', '¿Presenta ronquidos?'],
      ['boca_abierta', '52. ¿Respira con la boca abierta?', '¿Respira con la boca abierta?'],
    ]),
    tx('otros', 'Otros', TR(2, 'Otros', { exacto: true, col: 0 })),
  ]);

  f.seccion('cardiovascular', 'G. Del sistema cardiovascular', { grupo: G, pagina: 2 }, [
    ...preguntas(2, [
      ['cardiopatia', '53. Historia de cardiopatía congénita', 'Historia cardiopatía congénita'],
      ['soplos', '54. Soplos cardiacos', 'Soplos cardiacos'],
      ['fiebre_reumatica', '55. Fiebre reumática', 'Fiebre reumática'],
      ['endocarditis', '56. Endocarditis bacteriana', 'Endocarditis bacteriana'],
    ]),
    tx('otras', '57. Otras', TR(2, 'Otras:')),
  ]);

  f.seccion('hematologico', 'H. Del sistema hematológico', { grupo: G, pagina: 2 }, [
    sn('anemias', '58. ¿Ha sufrido el niño de anemias?', SN(2, '¿Ha sufrido el niño de anemias?')),
    tx('anemias_tipo', '58. ¿Qué tipo?', TR(2, '¿Qué tipo?')),
    sn('hemorragia_nasal', '59. ¿Hemorragia nasal espontánea?', SN(2, '¿Hemorragia nasal espontánea?')),
    op('manchas', '60. ¿Le aparecen manchas rojas en la piel?', [['si', 'Sí', null, 'Sí'], ['no', 'No', null, 'No']], {
      ancho: 'normal', en: TR(2, '¿Le aparecen manchas rojas en la piel?'),
    }),
    sn('manchas_extensas', '60. ¿Extensas?', SN(2, '¿Extensas?')),
    tx('manchas_donde', '60. ¿En qué parte del cuerpo?', TR(2, '¿En qué parte del cuerpo?')),
    sn('sangra', '61. ¿Sangra su niño con facilidad?', SN(2, '¿Sangra su niño con facilidad?')),
    sn('hemofilicos', '62. Antecedentes hemofílicos en la familia', SN(2, 'Antecedentes hemofílicos en la familia')),
  ]);

  f.seccion('neurologico', 'I. Del sistema neurológico', { grupo: G, pagina: 2 }, [
    sn('lenguaje', '63. Trastornos del lenguaje', SN(2, 'Trastornos del lenguaje')),
    mu('lenguaje_tipo', '63. Tipo de trastorno', [
      ['tartamudez', 'Tartamudez', Q(2, '□Tartamudez')], ['articulacion', 'Articulación', Q(2, '□Articulación')],
      ['coherencia', 'Coherencia', Q(2, '□Coherencia')], ['comprension', 'Comprensión', Q(2, '□Comprensión')],
    ], { marca: 'x' }),
    ...preguntas(2, [
      ['coordinacion', '64. ¿Problemas de coordinación motora?', '¿Problemas coordinación motora?'],
      ['equilibrio', '65. ¿Falta de equilibrio?', '¿Falta de equilibrio?'],
      ['caminar', '66. ¿Problemas al caminar?', '¿Problemas al caminar?'],
      ['convulsivos', '67. ¿Estados convulsivos?', '¿Estados convulsivos?'],
    ]),
    tx('convulsivos_frecuencia', '67. Frecuencia', TR(2, 'Frecuencia')),
    mu('convulsivos_asociados', '67. Asociados a', [
      ['fiebre', 'Fiebre alta', Q(2, 'Fiebre alta')], ['epilepsia', 'Epilepsia', Q(2, 'Epilepsia □')],
      ['cefaleas', 'Cefaleas', Q(2, 'Cefaleas')], ['paralisis', 'Parálisis cerebral', Q(2, 'Parálisis cerebral')],
      ['retardo', 'Retardo mental', Q(2, 'Retardo mental')],
    ], { marca: 'x' }),
    ...preguntas(2, [
      ['atencion', '68. Deficiencia en la atención', 'Deficiencia en la atención'],
      ['conducta_social', '69. Trastornos de la conducta social', 'Trastornos de la conducta social'],
    ]),
  ]);

  f.seccion('psicomotor', 'J. Desarrollo psicomotor (edad)', { grupo: G, pagina: 2 }, [
    tx('gatear', '70. ¿Comenzó a gatear?', TR(2, '¿Comenzó a gatear?')),
    tx('de_pie', '71. ¿Se sostuvo de pie?', TR(2, '¿Se sostuvo de pie?')),
    tx('camino', '72. ¿Caminó?', TR(2, '¿Caminó?')),
    tx('palabras', '73. ¿Pronunció las primeras palabras?', TR(2, '¿Pronunció las primeras palabras?')),
    tx('hablo', '74. ¿Habló?', TR(2, '¿Habló?')),
    tx('esfinteres', '75. ¿A qué edad controló los esfínteres?', TR(2, '¿A qué edad controló los esfínteres?')),
    tx('primer_diente', '76. ¿A qué edad le salió el primer diente?', TR(2, '¿A qué edad le salió el primer diente?')),
    sn('molestia', '77. ¿Tuvo alguna molestia?', SN(2, '¿Tuvo alguna molestia?')),
    op('molestia_tipo', '77. Tipo de molestia', [['local', 'Local', Q(2, 'Local')], ['general', 'General', Q(2, 'General')]], { marca: 'x', ancho: 'normal' }),
    tx('molestia_cual', '77. ¿Cuál?', TR(2, '¿Cuál?', { desde: A(2, 'Local') })),
  ]);

  f.seccion('habitos', 'K. Hábitos', { grupo: G, pagina: 2 }, [
    sn('dedo', '78. ¿Succionó dedo?', SN(2, '¿Succionó dedo?')),
    tx('dedo_cual', '78. ¿Cuál?', TR(2, '¿Cuál?', { desde: A(2, '¿Succionó dedo?') })),
    tx('dedo_momento', '78. ¿En qué momento?', TR(2, '¿En qué momento?', { n: 0 })),
    tx('dedo_tiempo', '78. ¿Cuánto tiempo?', TR(2, '¿Cuánto tiempo?')),
    ...preguntas(2, [
      ['biberon', '79. ¿Tomó biberón?', '¿Tomó biberón?'],
      ['chupon', '80. ¿Usó chupón?', '¿Usó chupón?'],
      ['chupon_todavia', '80. ¿Lo usa todavía?', '¿Lo usa todavía?'],
    ]),
    tx('chupon_momento', '80. ¿En qué momento?', TR(2, '¿En qué momento?', { n: 1 })),
    ...preguntas(2, [
      ['labios', '81. ¿Succiona los labios?', '¿Succiona los labios?'],
      ['labios_muerde', '81. ¿Los muerde?', '¿Los muerde?'],
      ['unas', '82. ¿Se muerde las uñas?', '¿Se muerde las uñas?'],
    ]),
    tx('unas_frecuencia', '82. ¿Con qué frecuencia?', TR(2, '¿Con qué frecuencia?')),
    ...preguntas(2, [
      ['carrillos', '83. ¿Se muerde los carrillos?', '¿Se muerde los carrillos?'],
      ['mandibula', '84. ¿Amanece con dolor en la mandíbula?', '¿Amanece con dolor en la mandíbula?'],
      ['lengua', '85. ¿Succiona la lengua?', '¿Succiona la lengua?'],
      ['rechina', '86. ¿Rechina los dientes?', '¿Rechina los dientes?'],
    ]),
    mu('rechina_cuando', '86. ¿Cuándo?', [['dia', 'De día', Q(2, '¿De día?')], ['noche', 'De noche', Q(2, '¿De noche?')]], { marca: 'x' }),
    mu('conducta', '87. ¿Cuál ha sido la conducta de ustedes para controlar estos hábitos?', [
      ['aparatos', 'Colocarle aparatos', Q(2, 'Colocarle aparatos')], ['amargas', 'Sustancias amargas', Q(2, 'Sustancias amargas')],
      ['castigo', 'Castigo', Q(2, 'Castigo')], ['ridiculizarlo', 'Ridiculizarlo', Q(2, 'Ridiculizarlo')], ['comparar', 'Comparar', Q(2, 'Comparar')],
    ], { marca: 'x' }),
  ]);

  f.seccion('salud_bucal', 'II. De la salud bucal', { grupo: G, pagina: 2 }, [
    tx('cepillado', '88. ¿Cuántas veces se cepilla los dientes el niño?', EN(2, 346, 438, 172), { ancho: 'completo' }),
    tx('pasta', '89. ¿Con qué pasta dental se cepilla el niño(a)?', EN(2, 346, 457.5, 172), { ancho: 'completo' }),
    sn('anestesia', '90. ¿Le han colocado anestesia local a su niño(a)?', SN(2, '¿Le han colocado anestesia local')),
    sn('reaccion', '91. ¿Sufrió alguna reacción alérgica?', SN(2, '¿Sufrió alguna reacción alérgica?')),
    tx('reaccion_forma', '91. De haber reaccionado, ¿en qué forma se manifestó?', TR(2, 'manifestó?'), { ancho: 'completo' }),
  ]);

  f.seccion('resumen', 'Resumen de entrevista', { grupo: 'Anamnesis', pagina: 2 }, [
    ar('resumen', 'Resumen de entrevista', EN(2, 71, 580.5, 466), { lineas: 7, dy: 16.6 }),
  ]);

  // ── Hoja 3 ────────────────────────────────────────────────────────────────
  const X0 = (id, label, etiqueta, x = 158, hasta = 515) => tx(id, label, EN(3, x, y(3, etiqueta), hasta - x));
  f.seccion('examen_fisico', 'Examen físico general', { grupo: 'Examen clínico', pagina: 3 }, [
    tx('ectoscopia', 'Ectoscopía', TR(3, 'Ectoscopía:', { hasta: 305 })),
    nu('peso', 'Peso (kg)', TR(3, 'Peso', { hasta: 404 })),
    nu('talla', 'Talla (cm)', TR(3, 'Talla:', { hasta: 512 })),
    tx('piel', 'Piel y anexos', TR(3, 'Piel y anexos:', { hasta: 507 })),
    tx('tcs', 'Tejido celular subcutáneo', TR(3, 'Tejido celular subcutáneo:', { hasta: 510 })),
    tx('presion_arterial', 'Presión arterial', TR(3, 'Funciones vitales: P.A:.', { hasta: 233 })),
    nu('respiracion', 'Frecuencia respiratoria', TR(3, 'Resp:', { hasta: 317 })),
    nu('temperatura', 'Temperatura', TR(3, 'Temp:', { hasta: 409 })),
    nu('pulso', 'Pulso', TR(3, 'Pulso:', { hasta: 510 })),
  ]);

  f.seccion('extraoral', 'Examen estomatológico extraoral', { grupo: 'Examen clínico', pagina: 3 }, [
    X0('craneo', 'Forma de cráneo', 'Forma de Cráneo'),
    X0('cara', 'Forma de cara', 'Forma de Cara'),
    X0('atm', 'A.T.M.', 'A.T.M.'),
    X0('cuello', 'Cuello', 'Cuello'),
    tx('perfil_ap', 'Perfil anteroposterior', EN(3, 158, y(3, 'Perfil Ant-post'), 142)),
    tx('perfil_vertical', 'Perfil vertical', TR(3, 'Perfil vertical:', { hasta: 512 })),
    tx('deglucion', 'Función: deglución', TR(3, 'Deglución:', { hasta: 512 })),
    tx('respiracion', 'Función: respiración', TR(3, 'Respiración:', { hasta: 512 })),
    tx('fonacion', 'Función: fonación', TR(3, 'Fonación:', { hasta: 512 })),
    X0('habitos_orales', 'Hábitos orales', 'Hábitos Orales'),
  ]);

  f.seccion('tejidos_blandos', 'Intraoral: tejidos blandos', { grupo: 'Examen clínico', pagina: 3 }, [
    X0('labios', 'Labios', 'Labios', 160),
    X0('carrillos', 'Carrillos', 'Carrillos', 160),
    tx('paladar_duro', 'Paladar duro', TR(3, 'Duro', { hasta: 515 })),
    tx('paladar_blando', 'Paladar blando', TR(3, 'Blando', { hasta: 515 })),
    X0('orofaringe', 'Orofaringe', 'Orofaringe', 160),
    X0('lengua', 'Lengua', 'Lengua', 160),
    X0('piso_boca', 'Piso de boca', 'Piso de boca', 160),
    tx('encia_marginal', 'Encía marginal', TR(3, 'Encía marginal:', { hasta: 515 })),
    tx('encia_adherida', 'Encía adherida', TR(3, 'Encía adherida:', { hasta: 515 })),
    tx('encia_papilar', 'Encía papilar', TR(3, 'Encía papilar:', { hasta: 515 })),
    X0('saliva', 'Saliva', 'Saliva', 160),
  ]);

  f.seccion('tejidos_duros', 'Intraoral: tejidos duros', { grupo: 'Examen clínico', pagina: 3 }, [
    op('denticion', 'Tipo de dentición', [
      ['primaria', 'Primaria', C(A(3, 'Primaria'))], ['mixta', 'Mixta', C(A(3, 'Mixta'))], ['permanente', 'Permanente', C(A(3, 'Permanente'))],
    ]),
    tx('secuencia', 'Secuencia de erupción', TR(3, 'Secuencia erupción :', { hasta: 512 })),
    tx('cronologia', 'Cronología de erupción', TR(3, 'Cronología erupción:', { hasta: 512 })),
    tx('forma_superior', 'Forma de arcos: superior', TR(3, 'Superior:', { n: 0, hasta: 316 })),
    tx('forma_inferior', 'Forma de arcos: inferior', TR(3, 'Inferior:', { n: 0, hasta: 512 })),
    tx('tipo_superior', 'Tipo de arcos: superior', TR(3, 'Superior:', { n: 1, hasta: 316 })),
    tx('tipo_inferior', 'Tipo de arcos: inferior', TR(3, 'Inferior:', { n: 1, hasta: 512 })),
    tx('rmd', 'Oclusión: RMD', TR(3, 'RMD', { hasta: 316 })),
    tx('rmi', 'Oclusión: RMI', TR(3, 'RMI', { hasta: 512 })),
    tx('rcd', 'Oclusión: RCD', TR(3, 'RCD', { hasta: 316 })),
    tx('rci', 'Oclusión: RCI', TR(3, 'RCI', { hasta: 512 })),
    tx('overjet', 'Overjet', TR(3, 'Overjet:', { hasta: 318 })),
    tx('overbite', 'Overbite', TR(3, 'Overbite:', { hasta: 508 })),
  ]);

  // ── Hoja 4: odontograma ───────────────────────────────────────────────────
  const odo = anterior.secciones.find((x) => x.tipo === 'odontograma');
  f.seccion('odontograma', 'Odontograma', { pagina: 4, tipo: 'odontograma', denticion: odo?.denticion, hallazgos: odo?.hallazgos });
  f.mapa.campos['odontograma.especificaciones'] = { en: EN(4, 58, 575, 434), lineas: 4, dy: 15.6, t: 8 };
  f.mapa.campos['odontograma.observaciones'] = { en: EN(4, 58, 651, 434), lineas: 4, dy: 15.6, t: 8 };
  f.texto('{fecha_registro}', EN(4, 447, 137.5, 50), { tapar: true, t: 8 });

  // ── Hoja 5 ────────────────────────────────────────────────────────────────
  f.seccion('diag_presuntivo', 'Diagnóstico presuntivo', { grupo: 'Diagnóstico', pagina: 5 }, [
    ar('estado_general', 'Del estado general', EN(5, 58, 108.6, 494), { lineas: 2, dy: 13.8 }),
    ti('De las condiciones estomatológicas'),
    ar('tejidos_blandos', 'Tejidos blandos', EN(5, 58, 174, 494), { lineas: 3, dy: 13.5 }),
    ar('tejidos_duros', 'Tejidos duros', EN(5, 58, 231.7, 494), { lineas: 3, dy: 13.4 }),
    ar('oclusion', 'Oclusión', EN(5, 58, 290.5, 494)),
    tx('riesgo_caries', 'Riesgo de caries', TR(5, 'Riesgo de caries:', { hasta: 259 })),
    tx('conducta', 'Conducta', TR(5, 'Conducta', { hasta: 462 })),
  ]);

  f.seccion('plan_diagnostico', 'Plan de trabajo para el diagnóstico', { grupo: 'Diagnóstico', pagina: 5 }, [
    ti('Exámenes radiográficos'),
    tx('bitewing', 'Radiografías bitewing', TR(5, 'Radiografías bitewing:', { hasta: 445 })),
    tx('periapicales', 'Radiografías periapicales', TR(5, 'Radiografías periapicales:', { hasta: 445 })),
    tx('panoramica', 'Radiografía panorámica', TR(5, 'Radiografía panorámica:', { hasta: 445 })),
    ti('Modelos de estudio'),
    tx('oclusion_primaria', 'Análisis de la oclusión en dentición primaria', TR(5, 'Análisis de la oclusión en dentición primaria:', { hasta: 443 })),
    tx('denticion_mixta', 'Análisis de la dentición mixta', TR(5, 'Análisis de la dentición mixta:', { hasta: 443 })),
    ti('Fotografías'),
    tx('intraorales', 'Intraorales', TR(5, 'Intraorales:', { hasta: 401 })),
    tx('extraorales', 'Extraorales', TR(5, 'Extraorales:', { hasta: 401 })),
    fe('fecha', 'Fecha', TR(5, 'Fecha:', { hasta: 178 })),
  ]);

  // ── Hoja 6 ────────────────────────────────────────────────────────────────
  const dientesIhos = ['16', '11', '26', '36', '31', '46'];
  const xIhos = [120, 168, 216, 264, 312, 360];
  f.seccion('ihos', 'Índice de higiene oral simplificado', { grupo: 'Índices', pagina: 6 }, [
    tb('ihos', 'IHOS (0 a 3 por pieza)', [
      ['fecha', 'Fecha', 'fecha', [62, 52], 2],
      ...dientesIhos.map((d, i) => [`d${d}`, `${d[0]}.${d[1]}`, 'numero', [xIhos[i], 44], 1]),
      ['ihos', 'IHOS', 'numero', [408, 58], 1],
      ['estado', 'Estado de higiene', 'texto', [472, 68], 2],
    ], [[6, 164], [6, 198], [6, 234]], { filaNombre: 'evaluación', t: 8 }),
    ti('Índice periodontal para niños y adolescentes'),
    nu('ipna_16', 'IPNA 1.6', EN(6, 218, 408, 32)), nu('ipna_11', 'IPNA 1.1', EN(6, 309, 408, 42)), nu('ipna_26', 'IPNA 2.6', EN(6, 400, 408, 32)),
    nu('ipna_46', 'IPNA 4.6', EN(6, 218, 438, 32)), nu('ipna_31', 'IPNA 3.1', EN(6, 309, 438, 42)), nu('ipna_36', 'IPNA 3.6', EN(6, 400, 438, 32)),
  ]);
  dientesIhos.forEach((d, i) => f.texto(`${d[0]}.${d[1]}`, EN(6, xIhos[i] + 14, 128, 22)));

  // ── Hoja 7 ────────────────────────────────────────────────────────────────
  const fechaDia = (i) => {
    const ini = s.geo(A(7, `DIA ${i} (`));
    const b1 = s.geo(A(7, '/', { exacto: true, y: 122, n: 2 * (i - 1) })), b2 = s.geo(A(7, '/', { exacto: true, y: 122, n: 2 * (i - 1) + 1 }));
    const fin = s.geo(A(7, ')', { exacto: true, y: 122, n: i - 1 }));
    const x0 = ini.x + ini.w + 0.5;
    return [EN(7, +x0.toFixed(1), 122, +(b1.x - x0 - 0.5).toFixed(1)), EN(7, +(b1.x + b1.w + 0.5).toFixed(1), 122, +(b2.x - b1.x - b1.w - 1).toFixed(1)),
      EN(7, +(b2.x + b2.w + 0.5).toFixed(1), 122, +(fin.x - b2.x - b2.w - 1).toFixed(1))];
  };
  const bordesDieta = [106, 139.4, 199.4, 232.5, 292, 325, 384, 417.5, 477.5, 510.6, 568];
  const filasDieta = [155, 200, 243.8, 288.8, 333.8, 377.5, 422.5, 470.6].map((t) => [7, +(t + 10).toFixed(1)]);
  const siDieta = s.geo(A(7, 'SÍ (')), noDieta = s.geo(A(7, 'NO (')), c1 = s.geo(A(7, ')', { exacto: true, cerca: [397, 552] })), c2 = s.geo(A(7, ')', { exacto: true, cerca: [443, 552] }));
  f.seccion('dieta', 'Ficha diario dietético', { grupo: 'Índices', pagina: 7 }, [
    ...[1, 2, 3, 4, 5].map((i) => fe(`dia${i}`, `Día ${i}: fecha`, null, { partes: fechaDia(i), t: 7 })),
    tb('dieta', 'Alimentos ingeridos (hora y alimentos por día)', [1, 2, 3, 4, 5].flatMap((i) => [
      [`d${i}_hora`, `Día ${i}: hora`, 'hora', [bordesDieta[2 * (i - 1)] + 1.5, 31], 1],
      [`d${i}_alimentos`, `Día ${i}: alimentos`, 'texto', [bordesDieta[2 * (i - 1) + 1] + 1.5, 57], 2],
    ]), filasDieta, { fijas: ['Extra', 'Desayuno', 'Extra', 'Almuerzo', 'Extra', 'Cena', 'Extra', 'GAE (anotado por el alumno)'], t: 6.5, lineas: 4, dy: 8.5 }),
    tx('promedio_gae', 'Promedio GAE', TR(7, 'PROMEDIO GAE:', { dx: 1, hasta: 225 }), { tapar: true }),
    op('cariogenica', 'Dieta cariogénica', [
      ['si', 'Sí', [7, +(siDieta.x + siDieta.w).toFixed(1), 544, +(c1.x - siDieta.x - siDieta.w).toFixed(1), 10]],
      ['no', 'No', [7, +(noDieta.x + noDieta.w).toFixed(1), 544, +(c2.x - noDieta.x - noDieta.w).toFixed(1), 10]],
    ], { marca: 'x', ancho: 'normal' }),
  ]);

  // ── Hoja 8 ────────────────────────────────────────────────────────────────
  const R = (t, x, yy, o = {}) => C(A(8, t, { cerca: [x, yy], ...o }), 2);
  const factor = (id, label, ops) => op(id, label, ops.map(([oid, texto, caja]) => [oid, texto, caja]));
  f.seccion('riesgo_caries', 'Evaluación del riesgo de caries', { grupo: 'Índices', pagina: 8 }, [
    ti('Parte 1 – Historia (entrevista con el padre o apoderado)'),
    factor('cuidado_especial', 'Necesidades de cuidado de salud especial (coordinación motora o cooperación)', [['alto', 'Sí', R('SI', 362, 196)], ['bajo', 'No', R('NO', 482, 196)]]),
    factor('saliva', 'Condición de salud que afecta la saliva (boca seca)', [['alto', 'Sí', R('SI', 362, 217)], ['bajo', 'No', R('NO', 482, 217)]]),
    factor('asistencia', 'Asistencia al odontólogo', [['alto', 'Ninguna', R('NINGUNA', 362, 248)], ['moderado', 'Irregular', R('IRREGULAR', 418, 248)], ['bajo', 'Regular', R('REGULAR', 486, 248)]]),
    factor('tiene_caries', 'El niño tiene caries', [['alto', 'Sí', R('SI', 362, 269)], ['bajo', 'No', R('NO', 482, 269)]]),
    factor('ultima_lesion', 'Tiempo desde la última lesión de caries', [['alto', 'Menos de 12 meses', R('<12 meses', 341, 290)], ['moderado', '12 a 24 meses', R('12 A 24 meses', 400, 290)], ['bajo', 'Más de 24 meses', R('>24 meses', 482, 290)]]),
    factor('aparatos', 'Usa aparatos ortodónticos o bucales', [['alto', 'Sí', R('SI', 362, 310)], ['bajo', 'No', R('NO', 482, 310)]]),
    factor('familia_caries', 'Los padres o hermanos tienen caries', [['alto', 'Sí', R('SI', 362, 331)], ['bajo', 'No', R('NO', 482, 331)]]),
    factor('socioeconomico', 'Estatus socioeconómico de los padres', [['alto', 'Bajo', R('Bajo', 362, 352)], ['moderado', 'Medio', R('Medio', 421, 352)], ['bajo', 'Alto', R('Alto', 482, 352)]]),
    factor('azucares', 'Exposición diaria a azúcares entre comidas', [['alto', 'Más de 3', R('>3', 362, 383)], ['moderado', '1 a 2', R('1 a 2', 419, 383)], ['bajo', 'Sólo con los alimentos', U(A(8, 'Sólo con los'), A(8, 'alimentos', { cerca: [471, 393] }))]]),
    factor('cepillado', 'Veces por día que se cepilla', [['alto', '1 o menos', R('≤1', 362, 414)], ['moderado', '1', R('1', 419, 414, { exacto: true })], ['bajo', '2 a 3', R('2-3', 479, 414)]]),
    factor('fluoruros', 'Exposición a fluoruros', [
      ['alto', 'No usa pasta fluorada ni suplementos', U(A(8, 'No usa pasta dental'), A(8, 'fluorada y no toma', { cerca: [234, 445] }), A(8, 'suplementos de Flúor', { cerca: [234, 455] }))],
      ['moderado', 'Pasta fluorada, sin suplementos', U(A(8, 'Usa pasta dental', { cerca: [343, 435] }), A(8, 'fluorada y no toma', { cerca: [340, 445] }), A(8, 'suplementos de Flúor', { cerca: [340, 455] }))],
      ['bajo', 'Pasta fluorada y suplementos', U(A(8, 'Usa pasta dental', { cerca: [447, 435] }), A(8, 'fluorada y toma'), A(8, 'suplementos de flúor'))],
    ]),
    ti('Parte 2 – Evaluación clínica (examen intraoral)'),
    factor('placa', 'Placa dental visible', [['alto', 'Presente', R('Presente', 376, 490)], ['bajo', 'Ausente', R('Ausente', 517, 490)]]),
    factor('gingivitis', 'Gingivitis', [['moderado', 'Presente', R('Presente', 411, 514)], ['bajo', 'Ausente', R('Ausente', 116, 524)]]),
    factor('desmineralizacion', 'Áreas de desmineralización de esmalte', [['alto', '1 o más', R('1 ó más', 376, 545)], ['moderado', '1', R('1', 447, 545, { exacto: true })], ['bajo', 'Ninguna', R('Ninguna', 482, 545)]]),
    factor('defectos', 'Defectos en el esmalte, fosas y fisuras profundas', [['moderado', 'Presente', R('Presente', 376, 566)], ['bajo', 'Ausente', R('Ausente', 517, 566)]]),
    ti('Parte 3 – Evaluación profesional suplementaria (opcional)'),
    factor('rx_caries', 'Evidencia radiográfica de caries de esmalte', [['alto', 'Presente', R('Presente', 376, 587)], ['bajo', 'Ausente', R('Ausente', 517, 587)]]),
    factor('estreptococos', 'Niveles de Streptococcus mutans o lactobacilos', [['alto', 'Alto', R('Alto', 376, 607)], ['moderado', 'Moderado', R('Moderado', 426, 607)], ['bajo', 'Bajo', R('Bajo', 482, 607)]]),
  ]);

  // ── Hoja 9 ────────────────────────────────────────────────────────────────
  const frankl = [['dp', 'Definitivamente positivo (++)', null, '(+ +)'], ['p', 'Positivo (+)', null, '( + )'], ['n', 'Negativo (−)', null, '( - )'], ['dn', 'Definitivamente negativo (−−)', null, '( - - )']];
  const visitas = [['1', 'Primera visita'], ['2', 'Segunda visita'], ['3', 'Tercera visita'], ['4', 'Cuarta visita']];
  f.seccion('comportamiento', 'Ficha de manejo del comportamiento (Frankl)', { grupo: 'Índices', pagina: 9 }, [
    ...visitas.map(([n, label]) => op(`frankl_${n}`, label, frankl, { en: EN(9, 182, y(9, label, { n: 0 }), 78) })),
    tx('frankl_demas', 'Demás visitas (fecha y código)', EN(9, 71, 439, 380), { ancho: 'completo' }),
    ti('Técnicas de manejo del comportamiento a utilizar'),
    ...visitas.map(([n, label]) => tx(`tecnica_${n}`, label, EN(9, 145, y(9, label, { n: 1 }), 272), { ancho: 'completo' })),
    tx('tecnica_demas', 'Demás visitas', EN(9, 145, y(9, 'Demás visitas', { exacto: true }), 272), { ancho: 'completo' }),
  ]);

  // ── Hoja 10 ───────────────────────────────────────────────────────────────
  f.seccion('lesiones', 'Descripción clínica de las lesiones cariosas', { grupo: 'Diagnóstico', pagina: 10 }, [
    tb('lesiones', 'Lesiones cariosas', [['pieza', 'Pieza', 'texto', [102, 64], 1], ['descripcion', 'Descripción clínica', 'texto', [174, 380], 5]],
      [133, 179, 224, 269, 314, 359, 407, 452.5, 498, 541, 584, 627].map((t) => [10, t + 12]), { filaNombre: 'lesión', t: 8.5, lineas: 3, dy: 11 }),
  ]);

  // ── Hoja 11 ───────────────────────────────────────────────────────────────
  f.seccion('informe_rx', 'Informe radiográfico', { grupo: 'Diagnóstico', pagina: 11 }, [
    tb('informe', 'Interpretación radiográfica', [['pieza', 'Pieza', 'texto', [84, 37], 1], ['interpretacion', 'Interpretación', 'texto', [127, 398], 5]],
      [190.6, 225.6, 260.6, 295.6, 330.6, 365.6, 400.6, 435.6, 470.6, 520, 555, 590].map((t) => [11, +(t + 12).toFixed(1)]),
      { filaNombre: 'pieza', t: 8.5, lineas: 3, dy: 10 }),
  ]);

  // ── Hoja 12 ───────────────────────────────────────────────────────────────
  const piezasFila = (yy) => s.pag(12).items.filter((it) => Math.abs(it.y - yy) < 2 && /^\d\d$/.test(it.t.trim())).sort((a, b) => a.x - b.x);
  const nolla = (yy, yv, pref, nombre) => piezasFila(yy).map((it) => tx(`${pref}${it.t.trim()}`, `${it.t.trim()} – ${nombre}`, EN(12, +(it.x - 9).toFixed(1), yv, 34), { t: 8 }));
  f.seccion('panoramica', 'Informe de la radiografía panorámica', { grupo: 'Diagnóstico', pagina: 12 }, [
    tx('nasomaxilar', 'Zona nasomaxilar', TR(12, 'Zona nasomaxilar:', { hasta: 525 }), { ancho: 'completo' }),
    tx('mandibular', 'Zona mandibular', TR(12, 'Zona mandibular:', { hasta: 525 }), { ancho: 'completo' }),
    tx('anomalias', 'Anomalías dentales', TR(12, 'Anomalías dentales:', { hasta: 525 }), { ancho: 'completo' }),
    tx('erupcion', 'Secuencia y cronología de erupción dental', TR(12, 'Secuencia y cronología de erupción dental:', { hasta: 525 }), { ancho: 'completo' }),
    ti('Estadío de Nolla (piezas permanentes)'),
    ...nolla(223, 242, 'n', 'Estadío de Nolla'),
    ...nolla(410, 429, 'n', 'Estadío de Nolla'),
    ti('Reabsorción radicular (piezas temporales)'),
    ...nolla(290, 308, 'r', 'Reabsorción radicular'),
    ...nolla(350, 368, 'r', 'Reabsorción radicular'),
    ar('observaciones', 'Observaciones', EN(12, 72, 529, 440), { lineas: 4, dy: 21.7 }),
  ]);

  // ── Hoja 13 ───────────────────────────────────────────────────────────────
  const arco = ['FORMA', 'TIPO DE ARCO (BAUME)', 'ANCHO BICANINO', 'ANCHO BIMOLAR', 'LONGITUD DE ARCO', 'PERÍMETRO DE ARCO'];
  const idArco = ['forma', 'tipo', 'bicanino', 'bimolar', 'longitud', 'perimetro'];
  const nombreArco = ['Forma', 'Tipo de arco (Baume)', 'Ancho bicanino', 'Ancho bimolar', 'Longitud de arco', 'Perímetro de arco'];
  f.seccion('modelos_primaria', 'Análisis de modelos en dentición primaria', { grupo: 'Análisis de modelos', pagina: 13 }, [
    ti('Arco superior'),
    ...arco.map((t, i) => tx(`sup_${idArco[i]}`, nombreArco[i], EN(13, 210, y(13, t, { n: 0 }), 92))),
    ti('Arco inferior'),
    ...arco.map((t, i) => tx(`inf_${idArco[i]}`, nombreArco[i], EN(13, 430, y(13, t, { n: 1 }), 95))),
    ti('Relaciones intermaxilares'),
    ...['PTD', 'PTI', 'RCD', 'RCI'].map((t) => tx(t.toLowerCase(), { PTD: 'Plano terminal derecho', PTI: 'Plano terminal izquierdo', RCD: 'Relación canina derecha', RCI: 'Relación canina izquierda' }[t], EN(13, 370, y(13, t, { exacto: true }), 92))),
    tx('overjet', 'Overjet', EN(13, 265, 428, 195)),
    tx('overbite', 'Overbite', EN(13, 265, 455, 195)),
  ]);

  // ── Hoja 14 ───────────────────────────────────────────────────────────────
  const moyers = (pref, x1, x2) => [
    tx(`${pref}_suma`, 'Σ incisivos', EN(14, pref === 'mi' ? 188 : 428, 266, 75)),
    ...[['disp', 'Espacio disponible', 304], ['req', 'Espacio requerido', 323], ['disc', 'Discrepancia (ED – ER)', 343]].flatMap(([id, label, yy]) => [
      tx(`${pref}_${id}_der`, `${label}: derecho`, EN(14, x1, yy, 68)), tx(`${pref}_${id}_izq`, `${label}: izquierdo`, EN(14, x2, yy, 68)),
    ]),
    tx(`${pref}_total`, 'Total', EN(14, x1, 362, 143)),
  ];
  f.seccion('moyers', 'Análisis de modelos en dentición mixta (Moyers)', { grupo: 'Análisis de modelos', pagina: 14 }, [
    fe('fecha', 'Fecha', EN(14, 474, 141, 70)),
    tx('sup_der', 'Superior derecho', EN(14, 205, 176, 95)), tx('sup_izq', 'Superior izquierdo', EN(14, 306, 176, 95)),
    tx('inf_der', 'Inferior derecho', EN(14, 205, 197, 95)), tx('inf_izq', 'Inferior izquierdo', EN(14, 306, 197, 95)),
    ti('Maxilar inferior'),
    ...moyers('mi', 119, 193),
    ti('Maxilar superior'),
    ...moyers('ms', 358, 433),
    ar('conclusiones', 'Conclusiones', EN(14, 193, 382, 310), { lineas: 2, dy: 18 }),
  ]);
  f.texto('{paciente}', EN(14, 151, 141, 140), { t: 8 });
  f.texto('{edad}', EN(14, 323, 141, 50), { t: 8 });
  f.texto('{filiacion.sexo}', EN(14, 400, 141, 42), { t: 8 });

  // ── Hoja 15 ───────────────────────────────────────────────────────────────
  f.seccion('facial', 'Ficha de análisis facial', { grupo: 'Análisis facial', pagina: 15 }, [
    ti('Frontal: tercios faciales (mm)'),
    nu('tercio_superior', 'Tercio superior', TR(15, 'TERCIO SUPERIOR:', { hasta: 300 })),
    nu('tercio_medio', 'Tercio medio', TR(15, 'TERCIO MEDIO:', { hasta: 300 })),
    nu('tercio_inferior', 'Tercio inferior', TR(15, 'TERCIO INFERIOR:', { hasta: 300 })),
    tx('simetria', 'Simetría', TR(15, 'SIMETRÍA:', { n: 0, hasta: 290 })),
    tx('asimetria', 'Asimetría', TR(15, 'ASIMETRÍA:', { hasta: 535 })),
    op('apertura', 'Ángulo de apertura facial (normal 45° ± 5)', [
      ['dolicofacial', 'Dolicofacial', C(A(15, 'DOLICOFACIAL'))], ['mesofacial', 'Mesofacial', C(A(15, 'MESOFACIAL'))], ['braquifacial', 'Braquifacial', C(A(15, 'BRAQUIFACIAL'))],
    ]),
    ti('Lateral'),
    op('convexidad', 'Ángulo de convexidad facial', [
      ['clase1', 'Clase I (165–175)', C(A(15, 'CLASE I (165-175)'))], ['clase2', 'Clase II (165)', C(A(15, 'CLASE II (165)'))], ['clase3', 'Clase III (> 175)', C(A(15, 'CLASE III (> 175)'))],
    ]),
    op('nasolabial', 'Ángulo nasolabial (normal 102° ± 8)', [['aumentado', 'Aumentado', C(A(15, 'AUMENTADO'))], ['disminuido', 'Disminuido', C(A(15, 'DISMINUIDO'))]]),
  ]);

  // ── Hoja 16 ───────────────────────────────────────────────────────────────
  f.seccion('diag_definitivo', 'Diagnóstico definitivo', { grupo: 'Diagnóstico', pagina: 16 }, [
    ar('estado_general', 'Del estado general', EN(16, 71, 130.5, 432), { lineas: 2, dy: 15.5 }),
    ti('De las condiciones estomatológicas'),
    ar('tejidos_blandos', 'Tejidos blandos', EN(16, 71, 205.5, 415), { lineas: 2, dy: 15.5 }),
    ar('tejidos_duros', 'Tejidos duros', EN(16, 71, 250.5, 415), { lineas: 3, dy: 15.6 }),
    ar('oclusion', 'Oclusión', EN(16, 71, 310.5, 410)),
    tx('riesgo_caries', 'Riesgo de caries', TR(16, 'Riesgo de caries:', { hasta: 485 })),
    tx('comportamiento', 'Comportamiento', TR(16, 'Comportamiento:', { hasta: 480 })),
    ar('objetivo', 'Objetivo de tratamiento', EN(16, 71, 386.7, 415), { lineas: 2, dy: 15.6 }),
  ]);

  f.seccion('plan_tratamiento', 'Plan de tratamiento', { grupo: 'Plan de tratamiento', pagina: 16 }, [
    ar('sistemica', 'Fase sistémica', EN(16, 71, 471, 430), { lineas: 2, dy: 15.7 }),
    ar('urgencia', 'Fase de urgencia', EN(16, 71, 510.5, 430), { lineas: 2, dy: 15.6 }),
    ti('Fase estomatológica — educativa'),
    arS('consejeria', 'Consejería', 16, 'Consejería:', 487, { lineas: 3, dy: 16.6 }),
    tx('tecnica_cepillado', 'Técnica de cepillado', TR(16, 'Técnica de cepillado:', { hasta: 487 })),
    ti('Fase de higiene'),
    arS('profilaxis', 'Profilaxis', 16, 'Profilaxis:', 485, { dy: 16 }),
    arS('adecuacion', 'Adecuación del medio bucal en piezas', 16, 'Adecuación del medio bucal en piezas:', 487),
  ]);

  // ── Hoja 17 ───────────────────────────────────────────────────────────────
  const fase = (id, label, etiqueta) => arS(id, label, 17, etiqueta, 520);
  f.seccion('plan_fases', 'Plan de tratamiento: fases preventiva, correctiva y de mantenimiento', { grupo: 'Plan de tratamiento', pagina: 17 }, [
    ti('Fase preventiva'),
    fase('sellantes', 'Aplicación de sellantes en piezas', 'Aplicación de sellantes en piezas:'),
    fase('fluor', 'Aplicación de flúor', 'Aplicación de flúor:'),
    fase('mantenedor', 'Mantenedor de espacio', 'Mantenedor de espacio:'),
    ti('Fase correctiva'),
    fase('resina', 'Restauración con resina en piezas', 'Restauración con resina en piezas:'),
    fase('ionomero', 'Restauración con ionómero modificado con resina en piezas', 'Restauración con ionómero modificado con resina en piezas:'),
    fase('recubrimiento', 'Recubrimiento pulpar', 'Recubrimiento pulpar:'),
    fase('pulpotomia', 'Pulpotomía en piezas', 'Pulpotomía en piezas:'),
    fase('pulpectomia', 'Pulpectomía en piezas', 'Pulpectomía en piezas:'),
    fase('pulpar_joven', 'Tratamiento pulpar en diente permanente joven', 'Tratamiento Pulpar en diente permanente joven:'),
    fase('coronas_acero', 'Coronas de acero en piezas', 'Coronas de acero en piezas:'),
    fase('coronas_policarbonato', 'Coronas de policarbonato en piezas', 'Coronas de policarbonato en piezas:'),
    fase('corona_celuloide', 'Corona de celuloide en piezas', 'Corona de celuloide en piezas:'),
    fase('exodoncias', 'Exodoncias en piezas', 'Exodoncias en piezas:'),
    ti('Fase de mantenimiento'),
    ar('mantenimiento', 'Fase de mantenimiento', EN(17, 71, 512, 450), { lineas: 3, dy: 15.6 }),
  ]);

  // ── Hoja 18 ───────────────────────────────────────────────────────────────
  f.seccion('programacion', 'Programación del plan de tratamiento', { grupo: 'Plan de tratamiento', pagina: 18 }, [
    tb('citas', 'Citas', [['fecha', 'Fecha', 'fecha', [106, 48], 1], ['procedimiento', 'Procedimiento', 'texto', [160, 375], 4]],
      s.FILAS(18, { x: [78, 92], zona: [140, 670], patron: /^\d+$/ }), { filaNombre: 'cita', t: 8.5 }),
    fe('fecha', 'Fecha de aprobación', TR(18, 'Fecha:', { hasta: 283 })),
    tx('docente', 'Docente', TR(18, 'Docente:', { hasta: 455 })),
  ]);

  // ── Hoja 19: odontograma de evolución (opcional) ─────────────────────────
  f.seccion('odontograma_evolucion', 'Odontogramas de evolución', {
    grupo: 'Plan de tratamiento', pagina: 19, tipo: 'odontograma', opcional: true, conFecha: true, multiple: true, denticion: odo?.denticion, hallazgos: odo?.hallazgos,
  });
  f.mapa.campos['odontograma_evolucion.especificaciones'] = { en: EN(19, 72, y(19, '…', { x: [60, 80], n: 0 }), 440), lineas: 4, dy: 15.6, t: 8 };
  f.mapa.campos['odontograma_evolucion.observaciones'] = { en: EN(19, 72, y(19, 'Observaciones:') + 15.5, 440), lineas: 4, dy: 15.6, t: 8 };
  f.mapa.campos['odontograma_evolucion.fecha'] = { en: EN(19, 405, 97, 45), tapar: true, t: 8 };

  // ── Hoja 20 ───────────────────────────────────────────────────────────────
  f.seccion('evolucion', 'Hoja de evolución y tratamiento', { grupo: 'Plan de tratamiento', pagina: 20 }, [
    tb('evolucion', 'Evolución y tratamiento', [
      ['fecha', 'Fecha', 'fecha', [58, 66], 1], ['diagnostico', 'Diagnóstico', 'texto', [128, 124], 2], ['cie', 'Código CIE', 'texto', [256, 67], 1],
      ['tratamiento', 'Tratamiento realizado', 'texto', [327, 187], 3], ['operador', 'Nombre del operador', 'texto', [518, 124], 2],
    ], [107, 133, 159.4, 185.6, 212.5, 239, 265, 292, 320, 348, 377, 405].map((t) => [20, +(t + 12).toFixed(1)]),
    { filaNombre: 'registro', t: 8, lineas: 2, dy: 10 }),
  ]);

  f.seccion('firmas', 'Firma del docente', {
    pagina: 18,
    tipo: 'firmas',
    firmantes: [
      { id: 'docente', label: 'Sello y firma del docente', detalle: 'Aparece en el odontograma inicial, el diagnóstico presuntivo, la programación del plan de tratamiento y el odontograma de evolución (si se llenó).', quien: 'docente' },
    ],
  });
  f.firma('docente', [[4, 100, 703, 150, 30], [5, 100, 617, 150, 29], [18, 72, 692, 58, 24], [19, 112, 682, 150, 27]]);

  // Pie de cada hoja.
  f.texto('{hc}', s.PIE(['Nº de H.C']), { t: 8 });
  f.texto('{paciente}', s.PIE(['Nombre  de Paciente', 'Nombre de Paciente']), { t: 8 });
  f.texto('{operador}', s.PIE(['Nombre de Operador']), { t: 8 });
  return f;
}
