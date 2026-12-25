import { NOMES, dur, min, diaDe, hhmm as horaDe, MARCAS, marcaDe, feriadoNacional, lerFeriados, escreverFeriados, anoDosFeriados, jornadaDe, resumoJornada, efetivas, espelho, avisos } from './calc.js';
import { casa, moverPonteiros, ICONES, FEITO, TOQUE } from './desenhos.js';
import * as api from './dados.js';

const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const FUSO = 'America/Fortaleza';
const texto = (dia, o) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...o }).format(new Date(dia + 'T12:00:00Z'));
const curto = dia => texto(dia, { weekday: 'short', day: '2-digit', month: '2-digit' });
const guarda = {
  ler(k, v) { try { return JSON.parse(localStorage.getItem('ponto:' + k)) ?? v; } catch { return v; } },
  por(k, v) { localStorage.setItem('ponto:' + k, JSON.stringify(v)); },
};

let eu = guarda.ler('eu', null), aba = 'hoje', msg = '', ocupado = false, enviando = false;
let mes = diaDe(new Date()).slice(0, 7), dados = null, corr = null, jor = null, oco = null, fer = null;

// Batidas ----------------------------------------------------------------

function gps() {
  return new Promise(ok => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition(p => ok(p.coords), () => ok(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
  });
}
const fila = () => guarda.ler('fila', []);
const tirar = id => guarda.por('fila', fila().filter(b => b.chave !== id));

async function bater() {
  if (ocupado) return;
  ocupado = true; msg = 'Registrando…';
  // Vai para a fila antes de tudo: se o app fechar, a batida não se perde.
  const b = { chave: crypto.randomUUID(), momento: new Date().toISOString(), aparelho: guarda.ler('aparelho', 'proprio'), situacao: 'sem_gps', distancia: null };
  guarda.por('fila', [...fila(), b]);
  desenhar();
  Object.assign(b, api.situar(await gps(), guarda.ler('casa', null)));
  guarda.por('fila', fila().map(x => x.chave === b.chave ? b : x));
  try {
    const r = await api.registrar(b, false);
    tirar(b.chave);
    msg = r.repetida ? `Já havia uma batida às ${r.hora}.` : `Batida registrada às ${r.hora}.`;
  } catch (e) {
    if (e instanceof api.Recusa) { tirar(b.chave); msg = `Batida não aceita. Confira a data e a hora do iPhone e use a aba Corrigir.`; }
    else msg = `Sem internet. A batida das ${horaDe(new Date(b.momento))} ficou guardada e será enviada sozinha com o app aberto.`;
  }
  ocupado = false;
  await carregar();
}

async function esvaziar() {
  if (ocupado || enviando || eu?.papel !== 'empregada' || !fila().length) return;
  enviando = true;
  let mudou = false;
  for (const b of fila()) {
    try { await api.registrar(b, true); }
    catch (e) {
      if (!(e instanceof api.Recusa)) break;
      msg = `Batida das ${horaDe(new Date(b.momento))} recusada: ${e.message}`;
    }
    tirar(b.chave); mudou = true;
  }
  enviando = false;
  if (mudou) await carregar();
}

// Dados ------------------------------------------------------------------

async function carregar() {
  const pedido = mes;
  try {
    const [casa, d] = await Promise.all([api.lerCasa(), api.lerMes(mes, eu.papel)]);
    if (pedido !== mes) return;
    dados = d;
    guarda.por('casa', casa); guarda.por('mes:' + mes, d);
  } catch (e) {
    if (pedido !== mes) return;
    dados = guarda.ler('mes:' + mes, null);
    msg ||= 'Sem conexão. Mostrando o que está guardado neste aparelho.';
  }
  desenhar();
}

async function fazer(acao, ok) {
  if (ocupado) return;
  ocupado = true;
  try { await acao(); msg = ok; } catch (e) { msg = e.message; }
  ocupado = false;
  await carregar();
}

// Telas ------------------------------------------------------------------

const NOME_PAPEL = { empregada: 'Empregada', empregador: 'Empregador' };
const aviso = () => msg ? `<p class="msg" role="status">${esc(msg)}</p>` : '';
const batida = b => b.excluida ? `<s>${b.hora}</s>` : b.original && b.original !== b.hora ? `<s>${b.original}</s> ${b.hora}` : b.hora;

function pendentes() {
  const p = [...(dados?.correcoes || []), ...(dados?.ocorrencias || [])].filter(c => c.aprovada == null);
  const oque = c => c.de ? `<b>${curto(c.de)}${c.ate !== c.de ? ` a ${curto(c.ate)}` : ''}</b>: ${MARCAS[c.tipo].toLowerCase()}` : `<b>${curto(c.dia)}</b>: ${
    { incluir: `incluir ${c.hora}`, alterar: `mudar ${c.original} para ${c.hora}`, excluir: `desconsiderar ${c.original}` }[c.tipo]}`;
  if (!p.length) return '';
  return `<section><h2>Pedidos aguardando decisão</h2>${p.map(c => `<div class="l" style="display:grid"><p>${oque(c)}</p>
    <p>${c.motivo ? `“${esc(c.motivo)}” ` : ''}<span class="mut">${NOME_PAPEL[c.por]}</span></p>${c.minha ? '<p class="mut">Falta a outra pessoa decidir.</p>'
    : `<div class="par"><button class="pri" data-decide="${c.id}" data-ok="1">Aprovar</button><button data-decide="${c.id}">Recusar</button></div>`}</div>`).join('')}</section>`;
}

function telaHoje() {
  const agora = new Date(), hoje = diaDe(agora);
  const doMes = mes === hoje.slice(0, 7) ? dados : guarda.ler('mes:' + hoje.slice(0, 7), null);
  const v = efetivas((doMes?.batidas || []).filter(b => b.dia === hoje), (doMes?.correcoes || []).filter(c => c.dia === hoje)).filter(b => !b.excluida);
  const previsto = jornadaDe(hoje, doMes?.jornadas)?.previsto || [];
  const espera = fila().map(b => new Date(b.momento)).filter(d => diaDe(d) === hoje);
  const n = v.length + espera.length, nome = NOMES[n % 4];
  const linhas = [...v.map(batida), ...espera.map(d => `${horaDe(d)} <span class="mut">a enviar</span>`)];
  const marca = marcaDe(hoje, doMes?.ocorrencias, doMes?.feriados);
  const semLocal = eu.papel === 'empregador' && dados && !guarda.ler('casa', null);
  const anoF = anoDosFeriados(hoje), semFeriados = eu.papel === 'empregador' && doMes?.feriados && !doMes.regrasAntigas && anoF && !doMes.feriados[anoF];
  return `${aviso()}${semLocal ? '<section><h2>Falta informar o local da casa</h2><p>Sem ele, o GPS não consegue conferir as batidas. Faça isso quando estiver em casa.</p><button class="pri" data-aba="ajustes">Informar o local</button></section>' : ''}
    ${eu.papel === 'empregador' && doMes?.regrasAntigas ? '<p class="msg">Para usar feriado local, férias e faltas, publique as regras novas no Firebase.</p>' : ''}
    ${semFeriados ? `<section><h2>Feriados locais de ${anoF}</h2><p>Confira e grave os feriados estaduais e municipais do ano.</p><button class="pri" data-aba="ajustes" data-ir="feriados">Conferir feriados</button></section>` : ''}
    ${marca ? `<p class="msg"><b>${esc(marca.nome)}</b></p>` : ''}<section><p class="hora" id="rel">${horaDe(agora)}</p>
    ${eu.papel === 'empregada' ? `<button class="bater" id="bater" ${ocupado ? 'disabled' : ''} data-n="${n}">${TOQUE}<span>${ocupado ? 'Registrando…' : `Registrar ${nome.toLowerCase()}`}</span></button>
    <p class="c mut">A localização é lida só no momento da batida.</p>` : ''}
    ${Array.from({ length: Math.max(4, n) }, (_, i) => `<p class="l passo ${linhas[i] ? 'feito' : ''}"><i>${linhas[i] ? FEITO : ICONES[i % 4]}</i><span>${NOMES[i % 4]}${previsto[i] && !linhas[i] ? ` <span class="mut">previsto ${previsto[i]}</span>` : ''}</span><b>${linhas[i] || '–'}</b></p>`).join('')}</section>${pendentes()}`;
}

function telaMes() {
  const atual = diaDe(new Date()).slice(0, 7);
  const cab = `<section class="mesnav"><button data-mes="-1" aria-label="Mês anterior">‹</button><span>${texto(mes + '-01', { month: 'long', year: 'numeric' })}</span><button data-mes="1" aria-label="Próximo mês" ${mes >= atual ? 'disabled' : ''}>›</button></section>`;
  if (!dados) return `${aviso()}${cab}<section><p>Sem dados deste mês neste aparelho.</p></section>`;
  const e = espelho(mes, dados), cs = dados.conferencias;
  return `${aviso()}${cab}<section><div class="nums"><p><b>${dur(e.trabalhado)}</b>trabalhadas</p><p><b>${dur(e.extra)}</b>extras, acima da jornada</p><p><b>${dur(e.falta)}</b>abaixo da jornada</p>${e.dobro ? `<p><b>${dur(e.dobro)}</b>em domingo ou feriado, em dobro</p>` : ''}<p><b>${e.incompletos}</b>dias a resolver</p></div>
    ${e.incompletos ? '<p class="mut">Dias a resolver ficam fora dos totais.</p>' : ''}</section>
    ${e.dias.map(x => `<div class="dia"><p class="l" style="border:0;padding:0"><b>${curto(x.dia)}</b><b>${x.completo ? `${dur(x.trabalhado)}${x.extra ? ` · extra ${dur(x.extra)}` : ''}` : '–'}</b></p>
      ${x.todas.length ? `<p>${x.todas.map(batida).join(' · ')}</p>` : ''}${avisos(x, dados.hoje).map(a => `<p class="mut">${esc(a)}</p>`).join('')}</div>`).join('') || '<section><p>Nenhuma batida neste mês.</p></section>'}
    <section><h2>Conferência do mês</h2>${cs.map(c => `<p>${esc(c.nome)} (${NOME_PAPEL[c.papel].toLowerCase()}) conferiu em ${horaData(c.em)}.</p>`).join('') || '<p>Ninguém conferiu ainda.</p>'}
    ${mes < atual && !cs.some(c => c.papel === eu.papel) ? '<button class="pri" id="conferir">Conferi e concordo</button>' : ''}
    ${mes >= atual ? '<p class="mut nao-papel">A conferência abre quando o mês terminar.</p>' : ''}<button id="imprimir">Imprimir ou salvar em PDF</button>
    <div class="so-papel"><span>Empregada</span><span>Empregador</span></div></section>`;
}
const horaData = s => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }).format(new Date(s));

function telaCorrigir() {
  oco ??= { tipo: 'justificada', de: '', ate: '', motivo: '' };
  corr ??= { dia: diaDe(new Date()), op: 'incluir', hora: '', motivo: '' };
  const bs = (dados?.batidas || []).filter(b => b.dia === corr.dia);
  const op = (v, t) => `<option value="${v}" ${corr.op === v ? 'selected' : ''}>${t}</option>`;
  return `${aviso()}<section><h2>Pedir correção</h2><form id="fcorr"><label>Dia<input type="date" id="cdia" required max="${diaDe(new Date())}" value="${corr.dia}"></label>
    <label>O que corrigir<select id="cop">${op('incluir', 'Incluir uma batida que faltou')}${bs.map(b => op('alterar:' + b.id, `Mudar a hora de ${b.hora}`) + op('excluir:' + b.id, `Desconsiderar ${b.hora}`)).join('')}</select></label>
    ${corr.op.startsWith('excluir') ? '' : `<label>Hora correta<input type="time" id="chora" required value="${corr.hora}"></label>`}
    <label>Motivo<input id="cmotivo" required minlength="3" maxlength="300" value="${esc(corr.motivo)}"></label><button class="pri">Enviar pedido</button></form>
    ${dados?.conferencias.length ? '<p class="msg">Este mês já foi conferido. Um pedido novo reabre a conferência.</p>' : ''}<p class="mut">A outra pessoa precisa aprovar. A batida original continua no registro.</p></section>
    <section><h2>Marcar férias, falta ou feriado</h2>${dados?.regrasAntigas ? '<p class="msg">Ainda não disponível: falta publicar as regras novas no Firebase.</p>' : `<form id="foco">
    <label>Tipo<select id="otipo">${Object.entries(MARCAS).map(([k, t]) => `<option value="${k}" ${oco.tipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Primeiro dia<input type="date" id="ode" required value="${oco.de}"></label><label>Último dia<input type="date" id="oate" required value="${oco.ate}"></label>
    <label>Observação (opcional)<input id="omotivo" maxlength="100" value="${esc(oco.motivo)}"></label><button class="pri">Enviar marcação</button></form>
    <p class="mut">Não escreva doença nem diagnóstico. A outra pessoa precisa aprovar. Os feriados nacionais já aparecem sozinhos.</p>`}</section>${pendentes()}`;
}

// Horários previstos de uma jornada: o que é normal, o que é extra e o total da semana.
function contaJornada(minutos, previsto) {
  const r = resumoJornada(minutos, previsto);
  if (r.erro) return `<p class="${r.falta ? 'mut' : 'erro'}">${r.erro}</p>`;
  return `<p class="l"><span>${previsto[0]} às ${previsto[1]}</span><b>${dur(r.manha)}</b></p><p class="l"><span>${previsto[2]} às ${previsto[3]}</span><b>${dur(r.tarde)}</b></p>
    <p class="l"><span>Total por dia</span><b>${dur(r.total)}</b></p><p class="l"><span>Jornada normal</span><b>${dur(minutos)}</b></p>
    <p class="l"><span>Extra prevista${r.extra ? ` <span class="mut">a partir de ${relogio(r.fimNormal)}</span>` : ''}</span><b>${dur(r.extra)}</b></p>
    <p class="l"><span>Por semana, 5 dias</span><b>${dur(minutos * 5)}${r.extra ? ` + ${dur(r.extra * 5)} extras` : ''}</b></p>
    ${r.avisos.map(a => `<p class="mut">${a}</p>`).join('')}`;
}
const relogio = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function telaAjustes() {
  const ap = guarda.ler('aparelho', 'proprio'), raio = guarda.ler('casa', null)?.raio, j = dados?.jornadas.at(-1);
  jor ??= { desde: '', normal: j ? relogio(j.minutos) : '08:00', previsto: j ? [...j.previsto] : ['', '', '', ''] };
  return `${aviso()}${eu.papel === 'empregada' ? `<section><h2>Este aparelho</h2><label>Qual iPhone é este?<select id="aparelho"><option value="proprio" ${ap === 'proprio' ? 'selected' : ''}>iPhone da empregada</option><option value="casa" ${ap === 'casa' ? 'selected' : ''}>iPhone de casa</option></select></label></section>` : ''}
    ${eu.papel === 'empregador' ? `<section><h2>Local da casa</h2><p>${raio ? `Definido, com raio de ${raio} m.` : 'Ainda não definido.'}</p><form id="fcasa"><label>Raio em metros<input type="number" id="raio" min="30" max="1000" required value="${raio || 100}"></label><button class="pri">Estou em casa: usar este local</button></form></section>` : ''}
    <section><h2>Jornada</h2>${(dados?.jornadas || []).map(x => `<p>Desde ${x.desde.split('-').reverse().join('/')}: ${dur(x.minutos)} por dia (${x.previsto.join(', ')})${resumoJornada(x.minutos, x.previsto).extra ? `, mais ${dur(resumoJornada(x.minutos, x.previsto).extra)} de extra prevista` : ''}. <span class="mut">Cadastrada em ${horaData(x.em)}.</span></p>`).join('') || '<p>Ainda não cadastrada.</p>'}
    ${eu.papel === 'empregador' ? `<form id="fjor"><label>Vale a partir de<input type="date" id="jdesde" required value="${jor.desde}"></label><label>Jornada normal por dia, sem extra<input type="time" id="jmin" required value="${jor.normal}"></label>
      ${NOMES.map((n, i) => `<label>${n}<input type="time" id="jp${i}" required value="${jor.previsto[i]}"></label>`).join('')}<div class="msg" id="jconta" aria-live="polite">${contaJornada(min(jor.normal || '0:0'), jor.previsto)}</div><button class="pri">Cadastrar jornada</button></form><p class="mut">Para mudar ou corrigir, cadastre de novo. O registro anterior continua visível.</p>` : ''}</section>
    ${secaoFeriados()}
    <section><p>Conectado como ${esc(eu.nome)}.</p><button id="sair">Sair</button></section>`;
}

// Lista do ano, com os nacionais juntos. A de um ano novo começa com a cópia da anterior.
function secaoFeriados() {
  const hoje = diaDe(new Date()), atual = +hoje.slice(0, 4), fs = dados?.feriados || {};
  if (!dados || dados.regrasAntigas) return '';
  fer ??= { ano: anoDosFeriados(hoje) ?? atual + 1 };
  const base = fs[fer.ano] ?? fs[Object.keys(fs).filter(a => a < fer.ano).pop()] ?? [];
  fer.texto ??= escreverFeriados(base);
  const dias = [...Array(366)].map((_, i) => new Date(Date.UTC(fer.ano, 0, 1 + i)).toISOString().slice(0, 10)).filter(d => +d.slice(0, 4) === fer.ano);
  const lista = dias.map(d => [d, feriadoNacional(d) || fs[fer.ano]?.find(x => x.startsWith(d.slice(5)))?.slice(6), !feriadoNacional(d)]).filter(x => x[1]);
  return `<section id="feriados"><h2>Feriados</h2><label>Ano<select id="fano">${[atual, atual + 1].map(a => `<option ${a === fer.ano ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
    <p class="mut">${fs[fer.ano] ? 'Lista gravada.' : base.length ? 'Ainda não gravada. A lista abaixo é uma cópia do ano anterior: confira as datas.' : 'Os locais deste ano ainda não foram gravados.'}</p>
    <details><summary>Ver os ${lista.length} feriados de ${fer.ano}</summary>${lista.map(([d, n, local]) => `<p>${curto(d)}: ${esc(n)}${local ? ' <span class="mut">local</span>' : ''}</p>`).join('')}</details>
    ${eu.papel === 'empregador' ? `<form id="ffer"><label>Feriados estaduais e municipais, um por linha<textarea id="ftexto" rows="5" placeholder="24/06 Nome do feriado">${esc(fer.texto)}</textarea></label><button class="pri">Gravar feriados de ${fer.ano}</button></form><p class="mut">Os nacionais já estão incluídos.</p>` : ''}</section>`;
}

const telaLogin = () => `${aviso()}<section class="c"><div class="capa">${casa(horaDe(new Date()))}</div><h2>Seu ponto, em casa</h2><p>Registre entrada, intervalo e saída com um toque.</p><p class="mut">Use a conta Google autorizada para o ponto.</p><button class="pri" id="entrar">Entrar com o Google</button></section>`;

function desenhar() {
  const agora = new Date(), h = +horaDe(agora).slice(0, 2);
  $('topo').innerHTML = eu && aba === 'hoje'
    ? `<div class="cena"><div><h1>${h < 5 || h >= 18 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}, ${esc(eu.nome.split(' ')[0])}</h1>
      <p>${texto(diaDe(agora), { weekday: 'long', day: 'numeric', month: 'long' })}</p><p class="mut">${NOME_PAPEL[eu.papel]}</p></div>${casa(horaDe(agora))}</div>`
    : `<h1>Ponto</h1>${eu ? `<p>${esc(eu.nome)} · ${NOME_PAPEL[eu.papel]}</p>` : ''}`;
  $('abas').hidden = !eu;
  if (!api.configurado) return $('tela').innerHTML = '<section><p>Falta preencher o arquivo config.js. Veja o README.</p></section>';
  if (!eu) return $('tela').innerHTML = telaLogin();
  $('abas').innerHTML = [['hoje', 'Hoje'], ['mes', 'Mês'], ['corrigir', 'Corrigir'], ['ajustes', 'Ajustes']]
    .map(([k, t]) => `<button data-aba="${k}" aria-pressed="${k === aba}">${t}</button>`).join('');
  $('tela').innerHTML = { hoje: telaHoje, mes: telaMes, corrigir: telaCorrigir, ajustes: telaAjustes }[aba]();
}

// Eventos ----------------------------------------------------------------

function irMes(m) { mes = m; dados = guarda.ler('mes:' + m, null); desenhar(); return carregar(); }

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.aba) {
    aba = b.dataset.aba; msg = ''; jor = oco = fer = null;
    if (aba === 'corrigir') corr = null;
    const m = diaDe(new Date()).slice(0, 7);
    if (aba !== 'mes' && mes !== m) return irMes(m);
    desenhar();
    b.dataset.ir ? $(b.dataset.ir)?.scrollIntoView() : scrollTo(0, 0);
  } else if (b.dataset.mes) {
    const d = new Date(mes + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() + +b.dataset.mes);
    msg = ''; irMes(d.toISOString().slice(0, 7));
  } else if (b.id === 'entrar') {
    // Direto no toque: o iPhone bloqueia a janela do Google se houver espera antes.
    api.entrar().catch(err => {
      msg = /popup-closed|cancelled/.test(err.code) ? '' : 'Não foi possível entrar com o Google. Verifique a internet e tente de novo.';
      desenhar();
    });
  } else if (b.id === 'bater') {
    if (+b.dataset.n >= 4 && !confirm('As quatro batidas de hoje já foram feitas. Registrar mais uma?')) return;
    bater();
  } else if (b.dataset.decide) fazer(() => api.decidir(b.dataset.decide, !!b.dataset.ok, eu.papel), b.dataset.ok ? 'Pedido aprovado.' : 'Pedido recusado.');
  else if (b.id === 'conferir') fazer(() => api.conferir(mes, eu.papel, eu.nome), 'Conferência registrada.');
  else if (b.id === 'imprimir') print();
  else if (b.id === 'sair') {
    if (fila().length) { msg = 'Há batida ainda não enviada. Conecte à internet antes de sair.'; return desenhar(); }
    await api.sair();
    const ap = guarda.ler('aparelho', 'proprio');
    Object.keys(localStorage).filter(k => k.startsWith('ponto:')).forEach(k => localStorage.removeItem(k));
    guarda.por('aparelho', ap);
    eu = dados = null; aba = 'hoje'; msg = ''; desenhar();
  }
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  if (e.target.id === 'fcorr') {
    const [tipo, id] = corr.op.split(':');
    const a = { dia: corr.dia, tipo, batida: id || null, hora: tipo === 'excluir' ? null : corr.hora, motivo: corr.motivo.trim() };
    const agora = new Date();
    msg = a.motivo.length < 3 ? 'Explique o motivo.'
      : a.dia === diaDe(agora) && a.hora > horaDe(agora) ? 'Esse horário ainda não chegou.'
      : a.batida && dados?.correcoes.some(c => c.batida === a.batida && c.aprovada == null) ? 'Essa batida já tem um pedido aguardando decisão.' : '';
    if (msg) return desenhar();
    await fazer(() => api.pedirCorrecao(a, eu.papel), 'Pedido enviado.');
    if (msg === 'Pedido enviado.') { corr = null; desenhar(); }
  } else if (e.target.id === 'foco') {
    const o = { ...oco, motivo: oco.motivo.trim() };
    msg = o.ate < o.de ? 'O último dia não pode ser antes do primeiro.' : new Date(o.ate) - new Date(o.de) > 45 * 864e5 ? 'Marque no máximo 45 dias por vez.' : '';
    if (msg) { desenhar(); return scrollTo(0, 0); }
    await fazer(() => api.marcar(o, eu.papel), 'Marcação enviada.');
    if (msg === 'Marcação enviada.') { oco = null; desenhar(); }
    scrollTo(0, 0);
  } else if (e.target.id === 'ffer') {
    const r = lerFeriados(fer.texto, fer.ano), ano = fer.ano;
    msg = r.erro || '';
    if (!msg) { await fazer(() => api.gravarFeriados(ano, r.lista), `Feriados de ${ano} gravados.`); if (msg.endsWith('gravados.')) fer = { ano }; }
    desenhar(); scrollTo(0, 0);
  } else if (e.target.id === 'fcasa') {
    const raio = +$('raio').value; msg = 'Lendo o GPS…'; desenhar();
    const c = await gps();
    if (!c) { msg = 'O iPhone não informou a localização. Confira a permissão do GPS.'; return desenhar(); }
    if (c.accuracy > 100) { msg = 'GPS impreciso. Ligue a Localização Exata e tente perto de uma janela.'; return desenhar(); }
    fazer(() => api.definirCasa(c.latitude, c.longitude, raio), 'Local da casa definido.');
  } else if (e.target.id === 'fjor') {
    const j = { desde: jor.desde, minutos: min(jor.normal), previsto: jor.previsto };
    if (resumoJornada(j.minutos, j.previsto).erro) return $('jconta').scrollIntoView({ block: 'center' });
    await fazer(() => api.definirJornada(j), 'Jornada cadastrada.');
    if (msg === 'Jornada cadastrada.') { jor = null; desenhar(); scrollTo(0, 0); }
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'chora') corr.hora = e.target.value;
  if (e.target.id === 'ftexto') fer.texto = e.target.value;
  if (e.target.id === 'cmotivo') corr.motivo = e.target.value;
  if (e.target.closest('#foco')) {
    if (e.target.id === 'ode' && (!$('oate').value || $('oate').value < e.target.value)) $('oate').value = e.target.value;
    oco = { tipo: $('otipo').value, de: $('ode').value, ate: $('oate').value, motivo: $('omotivo').value };
  }
  if (e.target.closest('#fjor')) {
    jor = { desde: $('jdesde').value, normal: $('jmin').value, previsto: [0, 1, 2, 3].map(i => $('jp' + i).value) };
    $('jconta').innerHTML = contaJornada(min(jor.normal || '0:0'), jor.previsto);
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'fano') { fer = { ano: +e.target.value }; desenhar(); $('feriados').scrollIntoView(); }
  if (e.target.id === 'aparelho') guarda.por('aparelho', e.target.value);
  if (e.target.id === 'cop') { corr.op = e.target.value; desenhar(); }
  if (e.target.id === 'cdia' && e.target.value) {
    corr.dia = e.target.value; corr.op = 'incluir';
    corr.dia.slice(0, 7) === mes ? desenhar() : irMes(corr.dia.slice(0, 7));
  }
});

// Início -----------------------------------------------------------------

let ultimo = diaDe(new Date());
setInterval(() => {
  if ($('rel')) $('rel').textContent = horaDe(new Date());
  moverPonteiros(horaDe(new Date()));
  const d = diaDe(new Date());
  if (d !== ultimo) { ultimo = d; if (eu && aba === 'hoje') irMes(d.slice(0, 7)); }
}, 1000);
setInterval(esvaziar, 60000);
addEventListener('online', esvaziar);
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !eu || ocupado) return;
  await esvaziar();
  if (aba === 'hoje') carregar();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
desenhar();
if (eu) carregar().then(esvaziar); // abre com o que está guardado, mesmo sem internet
api.aoMudarLogin(async u => {
  if (!u) { eu = null; localStorage.removeItem('ponto:eu'); return desenhar(); }
  if (eu?.uid === u.uid) return esvaziar();
  try {
    const papel = await api.descobrirPapel();
    if (!papel) { msg = 'Esta conta Google não tem acesso ao ponto.'; return api.sair(); }
    eu = { uid: u.uid, nome: u.displayName || NOME_PAPEL[papel], papel }; msg = '';
    guarda.por('eu', eu);
    await carregar(); esvaziar();
  } catch (e) { msg = e.message; desenhar(); }
});
