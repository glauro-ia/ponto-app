// Cálculo da jornada. Horas em minutos desde a meia-noite.
export const TETO = 10 * 60;
export const INTERVALO = 60;
export const NOMES = ['Entrada', 'Saída para intervalo', 'Retorno', 'Saída'];

export const min = h => { const [a, b] = h.split(':'); return a * 60 + +b; };
export const dur = m => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
const FUSO = 'America/Fortaleza';
export const diaDe = d => new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
export const hhmm = d => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(d);
export function distancia(lat1, lng1, lat2, lng2) { // metros
  const r = Math.PI / 180, a = Math.sin((lat1 - lat2) * r / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lng1 - lng2) * r / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}
export const semana = dia => new Date(dia + 'T12:00:00Z').getUTCDay();

// A jornada que valia no dia. Sem jornada cadastrada, devolve null.
export const jornadaDe = (dia, js) => (js || []).filter(j => j.desde <= dia).pop() ?? null;

// Confere se os quatro horários fecham com a jornada normal (em minutos). Semana de 5 dias.
export function resumoJornada(minutos, previsto) {
  if (!minutos || previsto.length !== 4 || previsto.some(h => !h)) return { erro: 'Preencha a jornada e os quatro horários para ver o cálculo.', falta: true };
  const [e, i, r, s] = previsto.map(min);
  if (!(e < i && i < r && r < s)) return { erro: 'Os horários precisam estar em ordem.' };
  const manha = i - e, tarde = s - r, total = manha + tarde, extra = total - minutos, avisos = [];
  if (minutos > TETO) return { erro: 'A jornada normal vai até 10h por dia.' };
  if (extra < 0) return { manha, tarde, total, erro: `Os horários somam ${dur(total)}: faltam ${dur(-extra)} para a jornada de ${dur(minutos)}.` };
  if (r - i < INTERVALO) avisos.push('Intervalo menor que 1h.');
  if (total > TETO) avisos.push('O dia passa de 10h.');
  if (minutos > 480) avisos.push('Jornada acima de 8h por dia exige acordo escrito de compensação.');
  return { manha, tarde, total, extra, fimNormal: s - extra, avisos };
}

// Aplica as correções aprovadas (já em ordem de decisão), sem perder a hora original.
export function efetivas(batidas, correcoes) {
  const v = batidas.map(b => ({ ...b, original: null }));
  for (const c of correcoes) {
    if (c.aprovada !== true) continue;
    if (c.tipo === 'incluir') v.push({ id: 'c' + c.id, hora: c.hora, original: null, incluida: true });
    const b = v.find(x => x.id === c.batida);
    if (!b) continue;
    if (c.tipo === 'excluir') b.excluida = true;
    else { b.original ??= b.hora; b.hora = c.hora; b.excluida = false; }
  }
  return v.sort((a, b) => min(a.hora) - min(b.hora));
}

// Feriados nacionais. Os estaduais e municipais são marcados no app.
const FIXOS = { '01-01': 'Confraternização Universal', '04-21': 'Tiradentes', '05-01': 'Dia do Trabalho', '09-07': 'Independência',
  '10-12': 'Nossa Senhora Aparecida', '11-02': 'Finados', '11-15': 'Proclamação da República', '11-20': 'Consciência Negra', '12-25': 'Natal' };
export function feriadoNacional(dia) {
  const f = FIXOS[dia.slice(5)];
  if (f) return f;
  // Páscoa pelo algoritmo gregoriano; a Sexta-feira Santa é dois dias antes.
  const y = +dia.slice(0, 4), a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const pascoa = Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
  return new Date(pascoa - 2 * 864e5).toISOString().slice(0, 10) === dia ? 'Sexta-feira Santa' : null;
}

export const MARCAS = { feriado: 'Feriado estadual ou municipal', ferias: 'Férias', justificada: 'Falta justificada', folga: 'Folga ou dispensa',
  falta: 'Falta não justificada', normal: 'Dia normal (desfaz o que foi marcado)' };

// O que vale no dia: a última marcação aprovada. Feriado nacional só cede às férias.
export function marcaDe(dia, ocorrencias) {
  const o = (ocorrencias || []).filter(x => x.aprovada === true && x.de <= dia && dia <= x.ate).pop();
  const nac = feriadoNacional(dia);
  if (nac && o?.tipo !== 'ferias') return { tipo: 'feriado', nome: 'Feriado: ' + nac };
  if (!o || o.tipo === 'normal') return null;
  return { tipo: o.tipo, nome: (o.tipo === 'feriado' ? 'Feriado' : MARCAS[o.tipo]) + (o.motivo ? ': ' + o.motivo : '') };
}

export function calcular(dia, batidas, correcoes, jornadas, marca = null) {
  const todas = efetivas(batidas, correcoes), ok = todas.filter(b => !b.excluida);
  const completo = ok.length > 0 && ok.length % 2 === 0;
  const r = { todas, ok, completo, trabalhado: 0, extra: 0, falta: 0, dobro: 0, intervalo: 0, marca };
  if (!completo && !(marca && !ok.length)) return r;
  r.completo = true;
  ok.forEach((b, i) => {
    if (i % 2) r.trabalhado += min(b.hora) - min(ok[i - 1].hora);
    else if (i) r.intervalo += min(b.hora) - min(ok[i - 1].hora);
  });
  const j = jornadaDe(dia, jornadas);
  // Domingo e feriado trabalhados são contados à parte: em regra, pagos em dobro.
  if (semana(dia) === 0 || marca?.tipo === 'feriado') { r.dobro = r.trabalhado; return r; }
  if (!j) return { ...r, semJornada: true };
  const jornada = semana(dia) === 6 ? 0 : j.minutos;
  r.extra = Math.max(0, r.trabalhado - jornada);
  r.falta = marca && marca.tipo !== 'falta' ? 0 : Math.max(0, jornada - r.trabalhado);
  return r;
}

// Todos os dias com registro ou marcação, mais os dias úteis já passados sem nada.
export function espelho(mes, d) {
  const out = [], n = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate();
  for (let i = 1; i <= n; i++) {
    const dia = `${mes}-${String(i).padStart(2, '0')}`;
    const b = d.batidas.filter(x => x.dia === dia), c = d.correcoes.filter(x => x.dia === dia);
    const util = ![0, 6].includes(semana(dia)) && d.primeiro && dia >= d.primeiro && dia < d.hoje;
    const marca = marcaDe(dia, d.ocorrencias), fds = [0, 6].includes(semana(dia));
    const o = (d.ocorrencias || []).filter(x => x.aprovada !== true && x.de <= dia && dia <= x.ate);
    if (!b.length && !c.length && !util && !((marca || o.length) && !fds)) continue;
    const r = calcular(dia, b, c, d.jornadas, marca);
    // Hoje, só com entrada e saída para o intervalo, o dia ainda não acabou.
    if (dia === d.hoje && r.ok.length < 4 && !(marca && !r.ok.length)) Object.assign(r, { completo: false, trabalhado: 0, extra: 0, falta: 0, dobro: 0 });
    out.push({ dia, correcoes: c, ocorrencias: o, ...r });
  }
  const soma = k => out.reduce((s, x) => s + x[k], 0);
  return { dias: out, trabalhado: soma('trabalhado'), extra: soma('extra'), falta: soma('falta'), dobro: soma('dobro'),
    completos: out.filter(x => x.completo).length,
    incompletos: out.filter(x => !x.completo && x.dia < d.hoje).length };
}

export function avisos(x, hoje) {
  const a = x.marca ? [x.marca.nome] : [];
  for (const o of x.ocorrencias || []) a.push(`${MARCAS[o.tipo]}: ${o.aprovada === false ? 'pedido recusado' : 'aguardando decisão'}`);
  for (const b of x.todas) {
    const s = { fora: `fora de casa${b.distancia != null ? ` (${b.distancia} m)` : ''}`, sem_gps: 'sem GPS',
      imprecisa: 'GPS impreciso', sem_config: 'local da casa não definido' }[b.situacao];
    const f = [s, b.offline && 'hora do celular', b.aparelho === 'casa' && 'iPhone de casa'].filter(Boolean);
    if (f.length) a.push(`${b.original ?? b.hora}: ${f.join(', ')}`);
  }
  for (const c of x.correcoes) {
    const o = { incluir: `incluir ${c.hora}`, alterar: `${c.original} para ${c.hora}`, excluir: `desconsiderar ${c.original}` }[c.tipo];
    a.push(`Correção ${c.aprovada == null ? 'aguardando' : c.aprovada ? 'aprovada' : 'recusada'}: ${o} (${c.motivo})`);
  }
  if (!x.ok.length) { if (!x.marca) a.push(x.dia < hoje ? 'Sem registro' : 'Ainda sem registro'); }
  else if (!x.completo) a.push(x.dia === hoje ? 'Em andamento' : 'Falta batida');
  else {
    if (x.semJornada) a.push('Jornada não cadastrada: extra não calculada');
    if (x.falta && x.dia !== hoje) a.push(`Faltaram ${dur(x.falta)}`);
    if (x.ok.length > 2 && x.intervalo < INTERVALO) a.push('Intervalo menor que 1h');
    if (x.ok.length === 2 && x.trabalhado > 360) a.push('Sem intervalo registrado');
    if (x.trabalhado > TETO) a.push('Passou de 10h');
    if (x.dobro) a.push(`${semana(x.dia) === 0 ? 'Domingo' : 'Feriado'} trabalhado: ${dur(x.dobro)} em dobro`);
    if (x.marca?.tipo === 'ferias') a.push('Batida durante as férias: conferir');
  }
  return a;
}
