// Acesso ao Firebase. As regras de quem pode o quê estão em firestore.rules.
import { initializeApp } from './vendor/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, connectAuthEmulator } from './vendor/firebase-auth.js';
import { getFirestore, connectFirestoreEmulator, collection, doc, getDoc, getDocs, addDoc, setDoc, query, where, orderBy, limit,
  runTransaction, serverTimestamp, Timestamp } from './vendor/firebase-firestore-lite.js';
import { hhmm, diaDe, distancia } from './calc.js';

const cfg = window.PONTO;
export const configurado = !!cfg.apiKey;
let auth, db;
if (configurado) {
  const app = initializeApp(cfg);
  auth = getAuth(app); db = getFirestore(app);
  if (cfg.emulador) { // só nos testes
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}

// Recusa = o servidor entendeu e negou; não adianta reenviar. O resto é rede.
export class Recusa extends Error {}
async function rede(p) {
  let t;
  try {
    return await Promise.race([p, new Promise((_, n) => { t = setTimeout(() => n(new Error('tempo')), 15000); })]);
  } catch (e) {
    if (e instanceof Recusa) throw e;
    if (e.code === 'permission-denied' || e.code === 'invalid-argument') throw new Recusa('O servidor não aceitou esta operação.');
    throw new Error('Sem conexão com o servidor. Tente de novo.');
  } finally { clearTimeout(t); }
}

export const aoMudarLogin = f => configurado && onAuthStateChanged(auth, f);
export function entrar() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' }); // no iPhone de casa, nunca entrar direto na conta errada
  return signInWithPopup(auth, p);
}
export const sair = () => signOut(auth);

export async function descobrirPapel() {
  for (const p of ['empregada', 'empregador']) {
    try { await rede(getDoc(doc(db, 'acesso', p))); return p; } catch (e) { if (!(e instanceof Recusa)) throw e; }
  }
  return null;
}

const todos = async q => (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
const ms = t => t?.toMillis?.() ?? 0;

export async function lerCasa() {
  const c = await rede(todos(query(collection(db, 'casa'), orderBy('em', 'desc'), limit(1))));
  return c[0] ? { lat: c[0].lat, lng: c[0].lng, raio: c[0].raio } : null;
}

const ordem = (a, b) => (a.decididaEm || Infinity) - (b.decididaEm || Infinity) || a.criadoEm - b.criadoEm;

export async function lerMes(mes, papel) {
  const col = n => collection(db, n), ini = mes + '-01', fim = mes + '-31';
  const [bs, cs, ds, fs, js, um, os, hs, as, ss] = await rede(Promise.all([
    todos(query(col('batidas'), where('dia', '>=', ini), where('dia', '<=', fim))),
    todos(col('correcoes')), todos(col('decisoes')),
    todos(query(col('conferencias'), where('mes', '==', mes))), todos(col('jornadas')),
    todos(query(col('batidas'), orderBy('dia'), limit(1))),
    // Regras antigas no Firebase ainda não conhecem estas coleções: o resto do app segue funcionando.
    ...['ocorrencias', 'feriados', 'acordos', ...(papel === 'empregador' ? ['salarios'] : [])].map(n => todos(col(n)).catch(e => { if (e.code === 'permission-denied') return null; throw e; }))]));
  const decisao = Object.fromEntries(ds.map(d => [d.id, d]));
  const comDecisao = l => l.map(c => ({ ...c, criadoEm: ms(c.criadoEm), aprovada: decisao[c.id]?.aprovada ?? null,
    decididaEm: ms(decisao[c.id]?.em), minha: c.por === papel }));
  const correcoes = comDecisao(cs)
    .filter(c => c.aprovada === null || (c.dia >= ini && c.dia <= fim))
    .sort(ordem);
  const noMes = o => o.de <= fim && o.ate >= ini;
  const ocorrencias = comDecisao(os || []).filter(o => o.aprovada === null || noMes(o)).sort(ordem);
  // Pedido pendente de outro mês: busca a batida original para mostrar a hora.
  const horas = Object.fromEntries(bs.map(b => [b.id, hhmm(b.momento.toDate())]));
  await Promise.all(correcoes.map(async c => {
    if (c.batida && !horas[c.batida]) horas[c.batida] = hhmm((await rede(getDoc(doc(db, 'batidas', c.batida)))).data().momento.toDate());
    c.original = horas[c.batida] ?? null;
  }));
  const jornadas = js.map(j => ({ desde: j.desde, minutos: j.minutos, previsto: j.previsto, em: ms(j.em) }))
    .sort((a, b) => a.desde.localeCompare(b.desde) || a.em - b.em);
  const salarios = (ss || []).map(s => ({ desde: s.desde, valor: s.valor, em: ms(s.em) })).sort((a, b) => a.desde.localeCompare(b.desde) || a.em - b.em);
  const acordos = (as || []).map(a => a.assinadoEm).sort();
  // Vale a última lista de cada ano. Só reabre a conferência se mudou algum feriado deste mês.
  const feriados = {}; let mudouFeriado = 0;
  for (const h of (hs || []).sort((a, b) => ms(a.em) - ms(b.em))) {
    const doMes = l => (l || []).filter(x => `${h.ano}-${x.slice(0, 2)}` === mes).join();
    if (doMes(h.lista) !== doMes(feriados[h.ano])) mudouFeriado = ms(h.em);
    feriados[h.ano] = h.lista;
  }
  // A conferência só vale se nada mudou no mês depois dela.
  const mudou = Math.max(mudouFeriado, ...bs.map(b => ms(b.recebidoEm)), ...jornadas.filter(j => j.desde <= fim).map(j => j.em),
    ...correcoes.filter(c => c.dia >= ini && c.dia <= fim).flatMap(c => [c.criadoEm, c.decididaEm]),
    ...ocorrencias.filter(noMes).flatMap(o => [o.criadoEm, o.decididaEm]));
  const conf = {};
  for (const f of fs.map(f => ({ papel: f.por, nome: f.nome, em: ms(f.em) })).sort((a, b) => a.em - b.em)) if (f.em > mudou) conf[f.papel] = f;
  return { hoje: diaDe(new Date()), primeiro: um[0]?.dia ?? null, jornadas, correcoes, ocorrencias, feriados, salarios, acordos, regrasAntigas: [os, hs, as, ss].includes(null), conferencias: Object.values(conf),
    batidas: bs.map(b => ({ id: b.id, dia: b.dia, hora: hhmm(b.momento.toDate()), t: ms(b.momento), offline: b.offline,
      aparelho: b.aparelho, situacao: b.situacao, distancia: b.distancia })).sort((a, b) => a.t - b.t) };
}

// Reenviar a mesma batida (mesma chave) ou tocar duas vezes não duplica, nem em aparelhos diferentes.
export function registrar(b, offline) {
  const quando = new Date(b.momento), dia = diaDe(quando);
  return rede(runTransaction(db, async tx => {
    let n = 1;
    for (; n <= 12; n++) {
      const d = await tx.get(doc(db, 'batidas', `${dia}_${n}`));
      if (!d.exists()) break;
      const x = d.data(), t = x.momento.toDate();
      if (x.chave === b.chave) return { hora: hhmm(t), repetida: false };
      if (Math.abs(t - quando) <= 125000) return { hora: hhmm(t), repetida: true };
    }
    if (n > 12) throw new Recusa('Limite de batidas do dia. Use a aba Corrigir.');
    tx.set(doc(db, 'batidas', `${dia}_${n}`), { dia, n, chave: b.chave, offline, aparelho: b.aparelho,
      momento: offline ? Timestamp.fromDate(quando) : serverTimestamp(), recebidoEm: serverTimestamp(),
      situacao: b.situacao, distancia: b.distancia });
    return { nova: n };
  })).then(async r => r.nova ? { repetida: false, hora: await rede(getDoc(doc(db, 'batidas', `${dia}_${r.nova}`)))
    .then(d => hhmm(d.data().momento.toDate()), () => hhmm(quando)) } : r);
}

// As coordenadas ficam no aparelho; só a distância até a casa vai para o banco.
export function situar(coords, casa) {
  if (!coords) return { situacao: 'sem_gps', distancia: null };
  if (!casa) return { situacao: 'sem_config', distancia: null };
  if (coords.accuracy > 500) return { situacao: 'imprecisa', distancia: null };
  const d = Math.round(distancia(coords.latitude, coords.longitude, casa.lat, casa.lng));
  // A margem de erro do GPS (até 100 m) conta a favor de quem bate.
  return { situacao: d <= casa.raio + Math.min(coords.accuracy, 100) ? 'casa' : 'fora', distancia: d };
}

const novo = (c, o) => rede(addDoc(collection(db, c), o));
export const definirCasa = (lat, lng, raio) => novo('casa', { lat, lng, raio, em: serverTimestamp() });
export const definirJornada = j => novo('jornadas', { ...j, em: serverTimestamp() });
export const pedirCorrecao = (c, por) => novo('correcoes', { ...c, por, criadoEm: serverTimestamp() });
export const gravarFeriados = (ano, lista) => novo('feriados', { ano, lista, em: serverTimestamp() });
export const definirSalario = (valor, desde) => novo('salarios', { valor, desde, em: serverTimestamp() });
export const registrarAcordo = assinadoEm => novo('acordos', { assinadoEm, em: serverTimestamp() });
export const marcar = (o, por) => novo('ocorrencias', { ...o, por, criadoEm: serverTimestamp() });
export const decidir = (id, aprovada, por) => rede(setDoc(doc(db, 'decisoes', id), { aprovada, por, em: serverTimestamp() }));
export const conferir = (mes, por, nome) => novo('conferencias', { mes, por, nome, em: serverTimestamp() });
