import test from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID as uuid } from 'node:crypto';
import { initializeTestEnvironment, assertFails as nega, assertSucceeds as ok } from '@firebase/rules-unit-testing';
import { setLogLevel, doc, getDoc, getDocs, collection, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp as agora, Timestamp } from 'firebase/firestore';

setLogLevel('silent'); // as recusas esperadas poluem a saída
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
  .replace('EMAIL_DA_EMPREGADA', 'empregada@exemplo.test').replace('EMAIL_DO_EMPREGADOR', 'empregador@exemplo.test');
const env = await initializeTestEnvironment({ projectId: 'demo-regras', firestore: { rules, host: '127.0.0.1', port: 8080 } });
await env.clearFirestore();
test.after(() => env.cleanup());
const conta = (nome, t = {}) => env.authenticatedContext(nome, { email: nome + '@exemplo.test', email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...t }).firestore();
const A = conta('empregada'), E = conta('empregador');

const dia = d => new Date(d - 108e5).toISOString().slice(0, 10);
const as = (dias, h) => new Date(`${dia(Date.now() - dias * 864e5)}T${h}:00-03:00`);
function bater(db, quando, n, o = {}) {
  const d = o.dia ?? dia(quando ?? Date.now());
  return setDoc(doc(db, 'batidas', o.id ?? `${d}_${n}`), { dia: d, n, chave: uuid(), offline: !!quando, aparelho: 'proprio', situacao: 'casa', distancia: 5,
    momento: quando ? Timestamp.fromDate(quando) : agora(), recebidoEm: agora(), ...o.campos });
}
const corr = (db, o) => addDoc(collection(db, 'correcoes'), { dia: dia(as(3, '08:00')), tipo: 'incluir', batida: null, hora: '08:00', motivo: 'Esqueci', por: 'empregada', criadoEm: agora(), ...o });

test('estranhos não leem nem gravam', async () => {
  for (const db of [conta('outra'), env.unauthenticatedContext().firestore(), conta('empregada', { email_verified: false }),
    conta('empregada', { firebase: { sign_in_provider: 'password' } })]) {
    for (const c of ['batidas', 'correcoes', 'decisoes', 'conferencias', 'casa', 'jornadas', 'ocorrencias', 'feriados', 'salarios', 'acordos']) await nega(getDocs(collection(db, c)));
    await nega(getDoc(doc(db, 'acesso/empregada'))); await nega(bater(db, as(3, '08:00'), 1));
  }
});
test('cada conta só descobre o próprio papel', async () => {
  await ok(getDoc(doc(A, 'acesso/empregada'))); await nega(getDoc(doc(A, 'acesso/empregador'))); await ok(getDoc(doc(E, 'acesso/empregador')));
  await nega(setDoc(doc(E, 'qualquer/coisa'), { a: 1 }));
});
test('batidas: só a empregada, em ordem de posição, sem repetir', async () => {
  await nega(bater(E, as(3, '08:00'), 1));
  await nega(bater(A, as(3, '12:00'), 2));
  await ok(bater(A, as(3, '08:00'), 1));
  await nega(bater(A, as(3, '09:00'), 1));
  await nega(bater(A, as(3, '08:01'), 2));
  await ok(bater(A, as(3, '12:00'), 2));
  await ok(bater(A, as(3, '11:00'), 3)); // chegou atrasada do outro aparelho
});
test('batidas: hora, dia e campos não podem ser forjados', async () => {
  const q = as(4, '08:00');
  await nega(bater(A, q, 1, { campos: { offline: false } }));
  await nega(bater(A, null, 1, { campos: { offline: true, momento: Timestamp.fromDate(as(40, '08:00')) } }));
  await nega(bater(A, new Date(Date.now() + 36e5), 1));
  await nega(bater(A, q, 1, { dia: dia(as(5, '08:00')) }));
  await nega(bater(A, q, 1, { campos: { extra: 1 } }));
  await nega(bater(A, q, 1, { campos: { situacao: 'praia' } }));
  await nega(bater(A, q, 1, { campos: { recebidoEm: Timestamp.fromDate(q) } }));
  await ok(bater(A, as(4, '22:30'), 1)); // depois das 21h já é outro dia em UTC
  await ok(bater(A, null, 1));
});
test('nada é alterado nem apagado', async () => {
  const d = `batidas/${dia(as(3, '08:00'))}_1`;
  for (const db of [A, E]) { await nega(updateDoc(doc(db, d), { situacao: 'fora' })); await nega(deleteDoc(doc(db, d))); }
});
test('correções: a outra parte decide, uma única vez', async () => {
  const d = dia(as(3, '08:00')), b = d + '_1';
  await nega(corr(A, { por: 'empregador' })); await nega(corr(A, { motivo: 'x' })); await nega(corr(A, { hora: '25:00' }));
  await nega(corr(A, { dia: dia(Date.now() + 2 * 864e5) })); await nega(corr(A, { tipo: 'alterar', batida: d + '_9' }));
  await nega(corr(A, { tipo: 'alterar', batida: b, dia: dia(as(4, '08:00')) })); await nega(corr(A, { tipo: 'excluir', batida: b }));
  await ok(corr(A, { tipo: 'excluir', batida: b, hora: null })); await ok(corr(E, { por: 'empregador' }));
  const c = await ok(corr(A, { tipo: 'alterar', batida: b, hora: '07:50' }));
  const dec = (db, por, aprovada) => setDoc(doc(db, 'decisoes', c.id), { por, aprovada, em: agora() });
  await nega(dec(A, 'empregada', true)); await nega(dec(A, 'empregador', true));
  await ok(dec(E, 'empregador', true)); await nega(dec(E, 'empregador', false));
  await nega(setDoc(doc(E, 'decisoes/inexistente'), { por: 'empregador', aprovada: true, em: agora() }));
});
test('marcações: período válido e decisão da outra parte', async () => {
  const f = (db, o) => addDoc(collection(db, 'ocorrencias'), { de: '2027-01-04', ate: '2027-02-02', tipo: 'ferias', motivo: '', por: 'empregador', criadoEm: agora(), ...o });
  await nega(f(A)); await nega(f(E, { ate: '2027-01-03' })); await nega(f(E, { ate: '2027-06-01' })); await nega(f(E, { tipo: 'outro' })); await nega(f(E, { de: 'x' }));
  const o = await ok(f(E)), dec = (db, por) => setDoc(doc(db, 'decisoes', o.id), { por, aprovada: true, em: agora() });
  await nega(dec(E, 'empregador')); await ok(dec(A, 'empregada')); await nega(updateDoc(o, { ate: '2027-01-05' })); await nega(deleteDoc(o));
});
test('feriados locais: só o empregador, no formato certo', async () => {
  const f = (db, o) => addDoc(collection(db, 'feriados'), { ano: 2027, lista: ['02-03 Alfa', '12-10 São Beta'], em: agora(), ...o });
  await nega(f(A)); await nega(f(E, { lista: ['3/2 Alfa'] })); await nega(f(E, { lista: ['02-03 Alfa', 'x'] })); await nega(f(E, { lista: 'x' })); await nega(f(E, { ano: '2027' }));
  await ok(f(E)); await ok(f(E, { lista: [] })); await ok(getDocs(collection(A, 'feriados')));
});
test('salário: só o empregador lê; acordo: os dois leem', async () => {
  const s = { valor: 200000, desde: '2027-01-01', em: agora() }, a = { assinadoEm: dia(Date.now()), em: agora() };
  await nega(addDoc(collection(A, 'salarios'), s)); await nega(addDoc(collection(E, 'salarios'), { ...s, valor: 10.5 })); await nega(addDoc(collection(E, 'salarios'), { ...s, valor: -1 }));
  const r = await ok(addDoc(collection(E, 'salarios'), s)); await ok(getDocs(collection(E, 'salarios')));
  await nega(getDocs(collection(A, 'salarios'))); await nega(getDoc(doc(A, 'salarios', r.id))); await nega(deleteDoc(r));
  await nega(addDoc(collection(A, 'acordos'), a)); await nega(addDoc(collection(E, 'acordos'), { ...a, assinadoEm: dia(Date.now() + 2 * 864e5) }));
  await ok(addDoc(collection(E, 'acordos'), a)); await ok(getDocs(collection(A, 'acordos')));
});
test('conferência só de mês encerrado e em nome próprio', async () => {
  const f = (db, mes, por) => addDoc(collection(db, 'conferencias'), { mes, por, nome: 'Nome', em: agora() });
  await nega(f(A, dia(Date.now()).slice(0, 7), 'empregada')); await nega(f(A, '2026-01', 'empregador'));
  await ok(f(A, '2026-01', 'empregada')); await ok(f(E, '2025-12', 'empregador'));
});
test('casa e jornada: só o empregador', async () => {
  const casa = { lat: -7, lng: -35, raio: 100, em: agora() }, j = { desde: '2020-01-01', minutos: 480, previsto: ['08:00', '12:00', '13:00', '17:00'], em: agora() };
  for (const [c, o] of [['casa', casa], ['jornadas', j]]) { await nega(addDoc(collection(A, c), o)); await ok(addDoc(collection(E, c), o)); await ok(getDocs(collection(A, c))); }
  await nega(addDoc(collection(E, 'casa'), { ...casa, raio: 5 })); await nega(addDoc(collection(E, 'jornadas'), { ...j, minutos: 700 }));
});
