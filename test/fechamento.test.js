import test from 'node:test';
import assert from 'node:assert/strict';
import { fechar, lerValor } from '../docs/fechamento.js';
const dia = (d, ...h) => h.map((hora, i) => ({ id: d + i, dia: d, hora, situacao: 'casa' }));
const base = o => ({ hoje: '2027-02-01', primeiro: '2027-02-01', batidas: [], correcoes: [], ocorrencias: [], feriados: {}, acordos: [],
  jornadas: [{ desde: '2020-01-01', minutos: 480, previsto: ['08:00', '12:00', '13:00', '18:00'] }], salarios: [{ desde: '2027-01-01', valor: 200000 }], ...o });
test('extras, descanso semanal, dobro, atraso e falta', () => {
  const f = fechar('2027-01', base({ ocorrencias: [{ tipo: 'falta', de: '2027-01-07', ate: '2027-01-07', aprovada: true, motivo: '' }],
    batidas: [...dia('2027-01-04', '08:00', '12:00', '13:00', '18:00'), ...dia('2027-01-05', '08:00', '12:00', '13:00', '19:00'), ...dia('2027-01-06', '08:00', '12:00', '13:00', '16:30'), ...dia('2027-01-10', '08:00', '10:00')] }));
  assert.deepEqual([f.divisor, f.hora, f.uteis, f.descanso], [200, 1000, 25, 6]); // 5 domingos + 1º de janeiro
  assert.deepEqual([f.extras, f.dsr, f.dobro, f.atraso, f.faltas], [4500, 1080, 4000, 500, 6667]);
  assert.equal(f.bruto, 200000 + 4500 + 1080 + 4000 - 500 - 6667);
});
test('reajuste não muda o passado; sem salário não há conta', () => {
  const s = [{ desde: '2027-01-01', valor: 200000 }, { desde: '2027-02-01', valor: 300000 }];
  assert.equal(fechar('2027-01', base({ salarios: s })).salario, 200000); assert.equal(fechar('2027-02', base({ salarios: s })).salario, 300000);
  assert.equal(fechar('2026-12', base()), null); assert.equal(fechar('2027-01', base()).mudou, false);
});
test('sem acordo, avisa as horas entre 8h e a jornada', () => {
  const d = base({ jornadas: [{ desde: '2020-01-01', minutos: 500, previsto: ['08:00', '12:00', '13:00', '17:20'] }], batidas: dia('2027-01-04', '08:00', '12:00', '13:00', '17:20') });
  assert.equal(fechar('2027-01', d).acima8, 20); assert.equal(fechar('2027-01', d).acordo, false);
  assert.equal(fechar('2027-01', { ...d, acordos: ['2027-01-02'] }).acordo, true); assert.equal(fechar('2027-01', { ...d, acordos: ['2027-02-02'] }).acordo, false);
});
test('leitura do valor', () => {
  for (const [t, v] of [['2.100,00', 210000], ['R$ 2.100', 210000], ['2100', 210000], ['2100,5', 210050], ['2100.50', 210050], ['12.345,67', 1234567]]) assert.equal(lerValor(t), v, t);
  for (const t of ['', '0', 'abc', '2,100.00', '-5', '21.00,0']) assert.equal(lerValor(t), null, t);
});
