// Estimativa do que pagar no mês. Só o empregador vê; a folha oficial continua sendo a do eSocial.
import { espelho, jornadaDe as vigente, marcaDe, semana } from './calc.js';

export const ADICIONAL = { extra: 1.5, dobro: 2 }; // 50% nas extras; 100% em domingo e feriado
export const reais = c => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
// "2.100,50" ou "2100.50" em centavos; null se não for um valor.
export function lerValor(t) {
  const s = t.replace(/R\$|\s/g, ''), n = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /^\d+\.\d{1,2}$/.test(s) ? s : null;
  return n === null || !+n ? null : Math.round(n * 100);
}

export function fechar(mes, dados) {
  const e = espelho(mes, dados), n = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5), 0)).getUTCDate();
  const dias = Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
  const ultimo = dias.at(-1), sal = vigente(ultimo, dados.salarios), j = vigente(ultimo, dados.jornadas);
  if (!sal || !j) return null;
  // Divisor mensal: horas da semana / 6 x 30. Com 40h dá 200; com 44h, 220.
  const divisor = x => x.minutos * 25 / 60;
  const hora = d => { const s = vigente(d, dados.salarios), x = vigente(d, dados.jornadas); return s && x ? s.valor / divisor(x) : 0; };
  const descanso = dias.filter(d => semana(d) === 0 || marcaDe(d, [], dados.feriados)).length, uteis = n - descanso;
  let extras = 0, dobro = 0, atraso = 0, faltas = 0, diasFalta = 0, minAtraso = 0, acima8 = 0;
  for (const x of e.dias) {
    const h = hora(x.dia);
    extras += x.extra / 60 * h * ADICIONAL.extra; dobro += x.dobro / 60 * h * ADICIONAL.dobro;
    if (x.falta && !x.ok.length) { diasFalta++; faltas += (vigente(x.dia, dados.salarios)?.valor ?? 0) / 30; }
    else { minAtraso += x.falta; atraso += x.falta / 60 * h; }
    if (!x.dobro) acima8 += Math.max(0, x.trabalhado - x.extra - 480);
  }
  const r = { salario: sal.valor, divisor: divisor(j), hora: Math.round(hora(ultimo)), minExtra: e.extra, minDobro: e.dobro, minAtraso, diasFalta, uteis, descanso,
    extras: Math.round(extras), dsr: Math.round(extras / uteis * descanso), dobro: Math.round(dobro), atraso: Math.round(atraso), faltas: Math.round(faltas),
    incompletos: e.incompletos, aberto: ultimo >= dados.hoje, mudou: vigente(dias[0], dados.salarios) !== sal, acima8,
    acordo: (dados.acordos || []).some(a => a <= ultimo) };
  r.acrescimos = r.extras + r.dsr + r.dobro; r.descontos = r.atraso + r.faltas; r.bruto = r.salario + r.acrescimos - r.descontos;
  return r;
}
