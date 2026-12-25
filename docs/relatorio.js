// Relatório do mês: a tela, com calendário e linha do tempo, e a folha de ponto para imprimir e assinar.
import { NOMES, dur, min, semana, espelho, avisos, jornadaDe } from './calc.js';

const FUSO = 'America/Fortaleza';
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const texto = (dia, o) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...o }).format(new Date(dia + 'T12:00:00Z'));
export const curto = dia => texto(dia, { weekday: 'short', day: '2-digit', month: '2-digit' });
export const horaData = s => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }).format(new Date(s));
export const NOME_PAPEL = { empregada: 'Empregada', empregador: 'Empregador' };
export const batida = b => b.excluida ? `<s>${b.hora}</s>` : b.original && b.original !== b.hora ? `<s>${b.original}</s> ${b.hora}` : b.hora;
export const nomeMes = mes => { const t = texto(mes + '-01', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };

const diasDoMes = mes => Array.from({ length: new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5), 0)).getUTCDate() }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);

// Situação de um dia: classe da cor e rótulo.
function situacao(x, hoje) {
  if (!x) return ['', ''];
  if (!x.completo) return x.dia < hoje ? ['resolver', 'A resolver'] : x.dia === hoje ? ['andamento', 'Em andamento'] : ['', ''];
  if (x.marca && !x.ok.length) return x.marca.tipo === 'falta' ? ['falta', 'Falta'] : ['marcado', { feriado: 'Feriado', ferias: 'Férias', justificada: 'Justificada', folga: 'Folga' }[x.marca.tipo]];
  if (x.dobro) return ['dobro', 'Em dobro'];
  return x.falta ? ['falta', `Faltou ${dur(x.falta)}`] : x.extra ? ['extra', `+${dur(x.extra)}`] : ['certo', 'Completo'];
}

function calendario(mes, por, hoje) {
  const dias = diasDoMes(mes), vazios = (semana(dias[0]) + 6) % 7;
  const usados = new Set();
  const cel = dias.map(d => {
    const [c, r] = situacao(por[d], hoje); if (c) usados.add(c);
    const n = `${+d.slice(8)}`, cls = `cel ${c} ${d === hoje ? 'hoje' : ''} ${[0, 6].includes(semana(d)) ? 'fds' : ''}`;
    return por[d] ? `<button class="${cls}" data-dia="${d}" aria-label="Dia ${n}: ${r || 'sem registro'}">${n}</button>` : `<span class="${cls}">${n}</span>`;
  }).join('');
  const leg = [['certo', 'Completo'], ['extra', 'Com extra'], ['dobro', 'Em dobro'], ['marcado', 'Feriado, férias ou folga'], ['falta', 'Abaixo da jornada'], ['andamento', 'Hoje'], ['resolver', 'A resolver']];
  return `<div class="cal">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map(l => `<b aria-hidden="true">${l}</b>`).join('')}${'<span></span>'.repeat(vazios)}${cel}</div>
    <p class="leg">${leg.filter(([c]) => usados.has(c)).map(([c, t]) => `<span><i class="${c}"></i>${t}</span>`).join('')}</p>`;
}

// Períodos trabalhados em escala de horas; o fim do dia que passou da jornada sai em outra cor.
function linhaDoTempo(x, ini, fim) {
  if (!x.completo || !x.ok.length) return '';
  const p = []; for (let i = 0; i < x.ok.length; i += 2) p.push([min(x.ok[i].hora), min(x.ok[i + 1].hora)]);
  let resto = x.extra + x.dobro; const partes = [];
  for (const [a, b] of p.reverse()) {
    const e = Math.min(resto, b - a); resto -= e;
    if (e) partes.push([b - e, b, 'x']);
    if (b - e > a) partes.push([a, b - e, '']);
  }
  const pc = v => (v / (fim - ini) * 100).toFixed(2) + '%';
  return `<div class="tempo" aria-hidden="true">${partes.map(([a, b, c]) => `<i class="${c}" style="left:${pc(a - ini)};width:${pc(b - a)}"></i>`).join('')}</div>`;
}

function semanas(dias) {
  const s = [];
  for (const x of dias) {
    const seg = new Date(x.dia + 'T12:00:00Z'); seg.setUTCDate(seg.getUTCDate() - (semana(x.dia) + 6) % 7);
    const k = seg.toISOString().slice(0, 10);
    if (s.at(-1)?.k !== k) s.push({ k, dias: [] });
    s.at(-1).dias.push(x);
  }
  return s;
}

export function telaRelatorio(mes, dados, eu, atual, fechamento = '') {
  const e = espelho(mes, dados), cs = dados.conferencias, por = Object.fromEntries(e.dias.map(x => [x.dia, x]));
  const horas = e.dias.flatMap(x => x.completo ? x.ok.map(b => min(b.hora)) : []);
  const ini = Math.floor(Math.min(480, ...horas) / 60) * 60, fim = Math.ceil(Math.max(1080, ...horas) / 60) * 60;
  const normal = e.trabalhado - e.extra - e.dobro, pc = v => e.trabalhado ? (v / e.trabalhado * 100).toFixed(1) + '%' : '0%';
  const parte = (c, v, t) => v ? `<p class="l"><span><i class="cor ${c}"></i>${t}</span><b>${dur(v)}</b></p>` : '';
  return `<section class="resumo"><p class="total"><b>${dur(e.trabalhado)}</b> trabalhadas</p>
      ${e.trabalhado ? `<div class="fatias" aria-hidden="true"><i style="width:${pc(normal)}"></i><i class="x" style="width:${pc(e.extra)}"></i><i class="d" style="width:${pc(e.dobro)}"></i></div>` : ''}
      ${parte('', normal, 'Jornada normal')}${parte('x', e.extra, 'Extras, acima da jornada')}${parte('d', e.dobro, 'Domingo ou feriado, em dobro')}${parte('f', e.falta, 'Abaixo da jornada')}
      <p class="msg ${e.incompletos ? 'atencao' : ''}">${e.incompletos ? `<b>${e.incompletos} ${e.incompletos === 1 ? 'dia a resolver' : 'dias a resolver'}.</b> ${e.incompletos === 1 ? 'Fica' : 'Ficam'} fora dos totais até a correção.` : 'Nenhuma pendência neste mês.'}</p>${e.ajustados ? `<p class="mut">* Tolerância aplicada em ${e.ajustados} ${e.ajustados === 1 ? 'dia' : 'dias'}: variações de até 5 minutos por batida, no máximo 10 por dia, não contam.</p>` : ''}</section>
    ${fechamento}<section>${calendario(mes, por, dados.hoje)}</section>
    ${semanas(e.dias).map(s => { const t = k => s.dias.reduce((a, x) => a + x[k], 0), a = +s.dias[0].dia.slice(8), b = +s.dias.at(-1).dia.slice(8);
      return `<section class="semana"><p class="cab"><b>${a === b ? `Dia ${a}` : `Dias ${a} a ${b}`}</b><span>${t('trabalhado') ? dur(t('trabalhado')) : ''}${t('extra') ? `, com ${dur(t('extra'))} extras` : ''}</span></p>
        ${s.dias.map(x => { const [c, r] = situacao(x, dados.hoje);
          return `<div class="linha" id="d${x.dia}"><p class="data ${c}"><b>${+x.dia.slice(8)}</b>${texto(x.dia, { weekday: 'short' }).replace('.', '')}</p><div>
            <p class="l"><b>${x.completo && x.ok.length ? dur(x.trabalhado) + (x.ajustado ? '*' : '') : x.marca && !x.ok.length ? esc(x.marca.nome) : x.ok.length ? '' : 'Sem batidas'}</b>${r && !(x.marca && !x.ok.length) ? `<span class="tag ${c}">${r}</span>` : ''}</p>
            ${linhaDoTempo(x, ini, fim)}${x.todas.length ? `<p class="horas">${x.todas.map(b => `<span>${batida(b)}</span>`).join('')}</p>` : ''}
            ${avisos(x, dados.hoje).filter(t => t !== 'Em andamento' && !t.startsWith('Faltaram') && !(x.marca && !x.ok.length && t === x.marca.nome)).map(t => `<p class="mut">${esc(t)}</p>`).join('')}</div></div>`; }).join('')}</section>`; }).join('') || '<section><p>Nenhuma batida neste mês.</p></section>'}
    <section><h2>Conferência do mês</h2>${['empregada', 'empregador'].map(p => { const c = cs.find(c => c.papel === p);
      return `<p class="l passo ${c ? 'feito' : ''}"><i>${c ? '✓' : '–'}</i><span>${c ? `${esc(c.nome)} (${NOME_PAPEL[p].toLowerCase()}) conferiu em ${horaData(c.em)}.` : `${NOME_PAPEL[p]}: falta conferir`}</span></p>`; }).join('')}
    ${mes < atual && !cs.some(c => c.papel === eu.papel) ? '<button class="pri" id="conferir">Conferi e concordo</button>' : ''}
    ${mes >= atual ? '<p class="mut">A conferência abre quando o mês terminar.</p>' : ''}<button id="imprimir">Folha de ponto em PDF</button></section>`;
}

// Folha para assinar: todos os dias do mês, sem depender das cores.
export function folha(mes, dados, eu) {
  const e = espelho(mes, dados), por = Object.fromEntries(e.dias.map(x => [x.dia, x])), cs = dados.conferencias, dias = diasDoMes(mes);
  const nome = p => esc(cs.find(c => c.papel === p)?.nome || (eu.papel === p ? eu.nome : '')) || '______________________________';
  const js = [...new Set(dias.map(d => jornadaDe(d, dados.jornadas)).filter(Boolean))];
  const linha = d => {
    const x = por[d], fds = [0, 6].includes(semana(d)), t = k => x?.completo && x[k] ? dur(x[k]) : '';
    const obs = x ? avisos(x, dados.hoje) : [];
    if (x?.ok.length > 4) obs.unshift('Demais batidas: ' + x.ok.slice(4).map(b => b.hora).join(', '));
    return `<tr class="${fds ? 'fds' : ''}"><td>${d.slice(8)} ${texto(d, { weekday: 'short' }).replace('.', '')}</td>${[0, 1, 2, 3].map(i => `<td>${x?.ok[i] ? batida(x.ok[i]) : ''}</td>`).join('')}
      <td>${t('trabalhado')}${x?.ajustado ? '*' : ''}</td><td>${t('extra')}</td><td>${t('dobro')}</td><td>${t('falta')}</td><td class="obs">${obs.map(esc).join('; ')}</td></tr>`;
  };
  return `<h1>Folha de ponto</h1><p class="sub">${nomeMes(mes)}</p>
    <div class="partes"><p>Empregada: <b>${nome('empregada')}</b></p><p>Empregador: <b>${nome('empregador')}</b></p>
      <p class="larga">Jornada: ${js.map(j => `${dur(j.minutos)} por dia, de segunda a sexta${js.length > 1 ? `, desde ${j.desde.split('-').reverse().join('/')}` : ''}`).join('; ') || 'não cadastrada'}</p></div>
    <table><thead><tr><th>Dia</th>${NOMES.map(n => `<th>${n === NOMES[1] ? 'Intervalo' : n}</th>`).join('')}<th>Total</th><th>Extra</th><th>Em dobro</th><th>Faltou</th><th>Observações</th></tr></thead>
      <tbody>${dias.map(linha).join('')}</tbody>
      <tfoot><tr><td colspan="5">Total do mês</td><td>${dur(e.trabalhado)}</td><td>${dur(e.extra)}</td><td>${dur(e.dobro)}</td><td>${dur(e.falta)}</td><td class="obs">${e.incompletos ? `${e.incompletos} dia(s) a resolver, fora dos totais` : 'Sem pendências'}</td></tr></tfoot></table>
    <p class="nota">Hora riscada é a batida original, corrigida com aprovação da outra parte. "Em dobro" são as horas em domingo ou feriado, que não entram em "Extra".${e.ajustados ? ' * Variações de até 5 minutos por batida, no máximo 10 por dia, não são computadas (CLT, art. 58, § 1º); as batidas aparecem como foram registradas.' : ''}</p>
    <p class="nota">${cs.map(c => `Conferido no app por ${esc(c.nome)} (${NOME_PAPEL[c.papel].toLowerCase()}) em ${horaData(c.em)}.`).join(' ') || 'Ainda não conferido no app.'} Emitido em ${horaData(Date.now())}.</p>
    <div class="ass"><p>Empregada</p><p>Empregador</p></div><p class="data-ass">Data: ____/____/________</p>`;
}
