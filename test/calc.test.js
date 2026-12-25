import test from 'node:test';
import assert from 'node:assert/strict';
import { lerFeriados, escreverFeriados, anoDosFeriados, feriadoNacional, marcaDe, resumoJornada, calcular, espelho, avisos } from '../docs/calc.js';
const B = (...h) => h.map((hora, i) => ({ id: 'b' + i, hora, situacao: 'casa' }));
const J = [{ desde: '2020-01-01', minutos: 480, previsto: ['08:00', '12:00', '13:00', '17:00'] }];
const q = '2027-01-20';

test('9h trabalhadas: 1h extra', () => {
  const r = calcular(q, B('08:00', '12:00', '13:00', '18:00'), [], J);
  assert.deepEqual([r.trabalhado, r.extra, r.falta, r.intervalo], [540, 60, 0, 60]);
});
test('sem extra e com falta', () => {
  assert.equal(calcular(q, B('08:00', '12:00', '13:00', '17:00'), [], J).extra, 0);
  assert.equal(calcular(q, B('08:00', '12:00', '13:00', '16:06'), [], J).falta, 54);
});
test('sábado é todo extra', () => assert.equal(calcular('2027-01-23', B('08:00', '10:00'), [], J).extra, 120));
test('número ímpar de batidas não entra na conta', () => {
  const r = calcular(q, B('08:00', '12:00', '13:00'), [], J);
  assert.equal(r.completo, false); assert.equal(r.trabalhado, 0);
});
test('correções: só as aprovadas valem e a original permanece', () => {
  const c = [{ id: 1, tipo: 'incluir', hora: '17:00', aprovada: true }, { id: 2, tipo: 'alterar', batida: 'b0', hora: '07:50', aprovada: true },
    { id: 3, tipo: 'excluir', batida: 'b1', aprovada: false }, { id: 4, tipo: 'excluir', batida: 'b2', aprovada: null }];
  const r = calcular(q, B('08:00', '12:00', '13:00'), c, J);
  assert.equal(r.trabalhado, 490); assert.equal(r.todas[0].original, '08:00');
});
test('batida desconsiderada continua visível', () => {
  const r = calcular(q, B('08:00', '08:10', '12:00'), [{ id: 1, tipo: 'excluir', batida: 'b1', aprovada: true }], J);
  assert.equal(r.trabalhado, 240); assert.equal(r.todas.length, 3);
});
test('espelho lista dia útil sem registro, mas não o futuro nem antes do início', () => {
  const e = espelho('2027-01', { hoje: '2027-01-08', primeiro: '2027-01-05', correcoes: [], jornadas: J, batidas: B('08:00', '12:00').map(b => ({ ...b, dia: '2027-01-05' })) });
  assert.deepEqual(e.dias.map(d => d.dia.slice(8)), ['01', '05', '06', '07']); assert.equal(e.incompletos, 2);
});
test('avisos de intervalo e teto', () => {
  const x = { dia: q, correcoes: [], ...calcular(q, B('08:00', '12:00', '12:30', '19:00'), [], J) };
  assert.deepEqual(avisos(x, '2027-01-21'), ['Intervalo menor que 1h', 'Passou de 10h']);
});
test('hoje no intervalo ainda está em andamento', () => {
  const e = espelho('2027-01', { hoje: q, primeiro: q, correcoes: [], jornadas: J, batidas: B('08:00', '12:00').map(b => ({ ...b, dia: q })) });
  assert.equal(e.falta, 0); assert.deepEqual(avisos(e.dias.at(-1), q), ['Em andamento']);
});
test('mudança de jornada não altera o passado; sem jornada, avisa', () => {
  const js = [...J, { desde: '2027-01-20', minutos: 420, previsto: [] }], b = B('08:00', '12:00', '13:00', '17:00');
  assert.equal(calcular('2027-01-19', b, [], js).extra, 0); assert.equal(calcular(q, b, [], js).extra, 60);
  const x = { dia: q, correcoes: [], ...calcular(q, b, [], []) };
  assert.deepEqual([x.trabalhado, x.extra, x.falta], [480, 0, 0]); assert.match(avisos(x, '2027-01-21')[0], /não cadastrada/);
});
test('conta da jornada: total, extra, fim do horário normal e erros', () => {
  const r = resumoJornada(492, ['08:00', '12:00', '13:00', '18:00']);
  assert.deepEqual([r.manha, r.tarde, r.total, r.extra, r.fimNormal], [240, 300, 540, 48, 1032]); assert.equal(r.avisos.length, 1);
  assert.equal(resumoJornada(480, ['08:00', '12:00', '13:00', '17:00']).extra, 0);
  assert.match(resumoJornada(480, ['08:00', '12:00', '13:00', '16:30']).erro, /faltam 0h30/);
  assert.match(resumoJornada(480, ['08:00', '12:00', '11:00', '17:00']).erro, /em ordem/);
  assert.ok(resumoJornada(480, ['08:00', '', '', '']).falta);
});
test('feriados nacionais, com a Sexta-feira Santa', () => {
  assert.equal(feriadoNacional('2027-01-01'), 'Confraternização Universal');
  for (const d of ['2026-04-03', '2027-03-26', '2028-04-14', '2030-04-19']) assert.equal(feriadoNacional(d), 'Sexta-feira Santa');
  assert.equal(feriadoNacional('2027-03-28'), null);
});
const oc = (tipo, de, ate = de, aprovada = true) => ({ tipo, de, ate, aprovada, motivo: '' });
test('marcações: a última aprovada vale; feriado nacional só cede às férias', () => {
  assert.equal(marcaDe(q, [oc('ferias', q, q, null), oc('ferias', q, q, false)]), null);
  assert.equal(marcaDe(q, [oc('ferias', q), oc('normal', q)]), null);
  assert.equal(marcaDe('2027-01-01', [oc('normal', '2027-01-01')]).tipo, 'feriado');
  assert.equal(marcaDe('2027-01-01', [oc('ferias', '2026-12-20', '2027-01-10')]).tipo, 'ferias');
});
test('horas em dia marcado', () => {
  const meio = B('08:00', '12:00'), m = tipo => ({ tipo, nome: '' }), c = (b, t) => { const r = calcular(q, b, [], J, t && m(t)); return [r.completo, r.extra, r.falta, r.dobro]; };
  assert.deepEqual(c(meio, null), [true, 0, 240, 0]); assert.deepEqual(c(meio, 'justificada'), [true, 0, 0, 0]);
  assert.deepEqual(c(meio, 'feriado'), [true, 0, 0, 240]); assert.deepEqual(c([], 'falta'), [true, 0, 480, 0]);
  assert.deepEqual(c([], 'ferias'), [true, 0, 0, 0]); assert.deepEqual(c(B('08:00'), 'folga'), [false, 0, 0, 0]);
  assert.equal(calcular('2027-01-24', meio, [], J).dobro, 240);
});
test('espelho com feriado e férias, sem pendência', () => {
  const e = espelho('2027-01', { hoje: '2027-02-01', primeiro: '2027-01-29', correcoes: [], jornadas: J, batidas: [], ocorrencias: [oc('ferias', '2027-01-28', '2027-01-31')] });
  assert.deepEqual(e.dias.map(d => d.dia.slice(8)), ['01', '28', '29']); assert.equal(e.incompletos, 0); assert.equal(e.falta, 0);
});
test('lista de feriados locais', () => {
  const r = lerFeriados('10/12 - Beta\n\n3/2/2027 Alfa; x', 2027);
  assert.deepEqual(r.lista, ['02-03 Alfa, x', '12-10 Beta']); assert.equal(escreverFeriados(r.lista), '03/02 Alfa, x\n10/12 Beta');
  for (const t of ['sem data', '31/02 X', '29/02 X', '03/02/2026 X', '03/02 A\n03/02 B']) assert.ok(lerFeriados(t, 2027).erro, t);
  assert.ok(lerFeriados('29/02 X', 2028).lista); assert.deepEqual(lerFeriados('', 2027).lista, []);
  assert.equal(marcaDe('2027-02-03', [oc('normal', '2027-02-03')], { 2027: r.lista }).nome, 'Feriado: Alfa, x'); assert.equal(marcaDe('2028-02-03', [], { 2027: r.lista }), null);
  assert.deepEqual(['2026-12-24', '2026-12-25', '2027-01-01', '2027-11-30'].map(anoDosFeriados), [null, 2027, 2027, 2027]);
});
test('tolerância: 5 minutos por batida, 10 por dia, senão conta tudo', () => {
  // 8h normais mais 1h extra prevista: saída às 17:00 ou às 18:00.
  const T = [{ desde: '2020-01-01', minutos: 480, previsto: ['08:00', '12:00', '13:00', '18:00'] }];
  const c = (...h) => { const r = calcular(q, B(...h), [], T); return [r.trabalhado, r.extra, r.falta, !!r.ajustado]; };
  assert.deepEqual(c('08:00', '12:00', '13:00', '18:00'), [540, 60, 0, false]);
  assert.deepEqual(c('07:55', '12:00', '13:00', '18:05'), [540, 60, 0, true]);  // 5 + 5 = 10
  assert.deepEqual(c('07:55', '12:01', '13:00', '18:05'), [551, 71, 0, false]); // 11 no dia: conta tudo
  assert.deepEqual(c('07:54', '12:00', '13:00', '18:00'), [546, 66, 0, false]); // 6 numa batida
  assert.deepEqual(c('08:04', '12:00', '13:01', '17:00'), [480, 0, 0, true]);   // sem a extra
  assert.deepEqual(c('08:06', '12:00', '13:00', '17:00'), [474, 0, 6, false]);
  assert.deepEqual(c('08:03', '12:00'), [237, 0, 243, false]);
  const r = calcular(q, B('07:55', '12:00', '13:00', '18:05'), [], T, { tipo: 'feriado', nome: 'x' }); assert.equal(r.dobro, 550);
  assert.equal(calcular(q, B('07:55', '12:00', '13:00', '18:05'), [], T).ok[0].hora, '07:55');
});
