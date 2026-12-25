// Telas no navegador contra o emulador. Rode com: TELA=1 npm test (precisa do Playwright).
// A janela real do Google não é testada aqui: o login entra com uma credencial do emulador.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const { chromium, devices } = require('playwright');
const raiz = path.join(__dirname, '../docs'), PORTA = 54330;
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/ponto/config.js') { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end("window.PONTO={apiKey:'x',authDomain:'x',projectId:'demo-ponto',appId:'x',emulador:true}"); }
  const f = path.join(raiz, u.pathname === '/ponto/' ? 'index.html' : u.pathname.replace('/ponto/', ''));
  if (!u.pathname.startsWith('/ponto/') || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'text/plain' }); r.end(fs.readFileSync(f));
}).listen(PORTA);
const base = 'http://127.0.0.1:8080/v1/projects/demo-ponto/databases/(default)/documents/', dono = { authorization: 'Bearer owner', 'content-type': 'application/json' };
const batidas = async () => ((await (await fetch(base + 'batidas', { headers: dono })).json()).documents || []);

(async () => {
  const b = await chromium.launch(), foto = async (p, n) => process.env.FOTOS && p.screenshot({ path: `${process.env.FOTOS}/${n}.png`, fullPage: true });
  const abrir = async quem => {
    const { defaultBrowserType, ...d } = devices['iPhone 13'];
    const c = await b.newContext({ ...d, locale: 'pt-BR', permissions: ['geolocation'], geolocation: { latitude: -7, longitude: -35, accuracy: 10 } });
    const p = await c.newPage(); p.on('pageerror', e => { console.error('ERRO NA PÁGINA', e); process.exitCode = 1; });
    await p.goto(`http://localhost:${PORTA}/ponto/`); await p.locator('#entrar').waitFor();
    await p.evaluate(async q => {
      const a = await import(new URL('vendor/firebase-auth.js', location.href).href);
      await a.signInWithCredential(a.getAuth(), a.GoogleAuthProvider.credential(JSON.stringify({ sub: q, email: q + '@exemplo.test', email_verified: true, name: 'Pessoa ' + q })));
    }, quem);
    return p;
  };
  const fora = await abrir('estranho'); await fora.getByText('não tem acesso').waitFor(); await fora.locator('#entrar').waitFor(); await foto(fora, 'login');

  const chefe = await abrir('empregador'); await chefe.getByText('Falta informar o local').waitFor(); await foto(chefe, 'semlocal');
  assert.equal(await chefe.locator('#bater').count(), 0);
  await chefe.click('[data-aba=ajustes]'); await chefe.click('#fcasa button'); await chefe.getByText('Local da casa definido').waitFor();
  await chefe.fill('#jdesde', '2020-01-01');
  for (const [i, h] of ['08:00', '12:00', '13:00', '17:00'].entries()) await chefe.fill('#jp' + i, h);
  // A conta aparece enquanto digita, e horários que não fecham não são aceitos.
  await chefe.fill('#jp3', '16:30'); await chefe.getByText('faltam 0h30').waitFor(); await chefe.click('#fjor button');
  await chefe.fill('#jp3', '18:00'); await chefe.getByText('40h00 + 5h00 extras').waitFor(); await foto(chefe, 'conta');
  await chefe.fill('#jp3', '17:00'); await chefe.getByText('40h00', { exact: true }).waitFor();
  await chefe.click('#fjor button'); await chefe.getByText('Jornada cadastrada').waitFor(); await chefe.getByText('Desde 01/01/2020').waitFor(); await foto(chefe, 'ajustes');

  // Feriados locais: erro não perde o texto; depois de gravados, entram na lista do ano.
  await chefe.fill('#ftexto', '03/02 Alfa\nerrado'); await chefe.click('#ffer button'); await chefe.getByText('Não entendi a linha').waitFor();
  assert.equal(await chefe.inputValue('#ftexto'), '03/02 Alfa\nerrado');
  await chefe.fill('#ftexto', '03/02 Alfa'); await chefe.click('#ffer button'); await chefe.getByText(/^Feriados de \d+ gravados/).waitFor(); await chefe.fill('#ftexto', '03/02 Alfa');
  await chefe.click('summary'); await chefe.getByText('Alfa local').waitFor(); await foto(chefe, 'feriados');

  // Salário: valor errado não apaga o que foi digitado; depois, o fechamento aparece só para o empregador.
  await chefe.click('[data-aba=hoje]'); await chefe.getByText('Pendências').waitFor(); await foto(chefe, 'pendencias');
  await chefe.click('[data-ir=salario]'); await chefe.fill('#svalor', '2,000.00'); await chefe.fill('#sdesde', '2020-01-01'); await chefe.click('#fsal button'); await chefe.getByText('Não entendi o valor').waitFor();
  await chefe.fill('#svalor', '2.000,00'); await chefe.click('#fsal button'); await chefe.getByText('Salário gravado.').waitFor(); await chefe.getByText('Desde 01/01/2020: R$').waitFor();
  await chefe.fill('#adata', '2026-01-01'); await chefe.click('#facordo button'); await chefe.getByText('Assinado em 01/01/2026').waitFor();
  await chefe.click('[data-aba=mes]'); await chefe.getByText('Bruto estimado').waitFor(); await foto(chefe, 'fech');

  const emp = await abrir('empregada'); await emp.getByText('previsto 17:00').waitFor();
  await emp.click('[data-aba=mes]'); await emp.getByText('Conferência do mês').waitFor();
  for (const t of ['Bruto estimado', 'Fechamento']) assert.equal(await emp.getByText(t).count(), 0);
  assert.ok(!(await emp.evaluate(() => JSON.stringify(Object.values(localStorage)))).includes('200000'));
  await emp.click('[data-aba=ajustes]'); assert.equal(await emp.locator('#salario').count(), 0); await emp.click('[data-aba=hoje]');
  await emp.click('#bater'); await emp.getByText('Batida registrada').waitFor(); await emp.getByText('Registrar saída para intervalo').waitFor(); await foto(emp, 'hoje');

  // No iPhone de casa, logo em seguida: não duplica.
  const casa = await abrir('empregada'); await casa.locator('#bater').waitFor();
  await casa.click('[data-aba=ajustes]'); await casa.selectOption('#aparelho', 'casa'); await casa.click('[data-aba=hoje]');
  await casa.click('#bater'); await casa.getByText('Já havia uma batida').waitFor();

  // Recua a primeira batida 5 minutos, como administrador, para poder bater de novo.
  const [p1] = await batidas(), t = new Date(Date.parse(p1.fields.momento.timestampValue) - 3e5).toISOString();
  await fetch('http://127.0.0.1:8080/v1/' + p1.name + '?updateMask.fieldPaths=momento', { method: 'PATCH', headers: dono, body: JSON.stringify({ fields: { momento: { timestampValue: t } } }) });

  // Sem internet: guarda, reabre do cache e envia quando a rede volta.
  await emp.evaluate(() => navigator.serviceWorker.ready); await emp.reload(); await emp.locator('#bater').waitFor(); await emp.waitForTimeout(800);
  await emp.context().setOffline(true);
  await emp.click('#bater'); await emp.getByText('ficou guardada').waitFor(); await emp.getByText('a enviar').waitFor();
  await emp.reload(); await emp.getByText('a enviar').waitFor();
  await emp.context().setOffline(false); await emp.getByText('a enviar').waitFor({ state: 'detached' });
  const bs = (await batidas()).map(x => x.fields);
  assert.deepEqual(bs.map(x => [x.n.integerValue, x.offline.booleanValue, x.situacao.stringValue]), [['1', false, 'casa'], ['2', true, 'casa']]);

  // Correção pedida por uma e decidida pelo outro.
  await emp.click('[data-aba=corrigir]'); await emp.fill('#cmotivo', '<b>Teste</b>');
  await emp.locator('#cop').selectOption({ index: 1 }); await emp.fill('#chora', '00:00');
  await emp.click('#fcorr button'); await emp.getByText('Pedido enviado').waitFor();
  await chefe.reload(); await chefe.getByText('<b>Teste</b>').waitFor();
  await chefe.click('[data-ok]'); await chefe.getByText('Pedido aprovado.').waitFor();
  await chefe.click('[data-aba=mes]'); await chefe.getByText('Correção aprovada:').waitFor(); await foto(chefe, 'mes');
  // A folha impressa tem uma linha por dia do mês e troca a tela pelo papel.
  await chefe.evaluate(() => { window.print = () => { window.imprimiu = true; }; }); await chefe.click('#imprimir'); assert.ok(await chefe.evaluate(() => window.imprimiu));
  await chefe.emulateMedia({ media: 'print' }); assert.ok(await chefe.locator('#papel tbody tr').count() >= 28); assert.ok(!await chefe.locator('main').isVisible());
  await chefe.emulateMedia({ media: null }); await chefe.evaluate(() => { document.getElementById('papel').innerHTML = ''; });
  assert.ok(await chefe.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // Falta justificada em dia útil do mês passado, pedida por uma e aprovada pelo outro.
  const d = new Date(); d.setDate(0); while ([0, 6].includes(d.getDay())) d.setDate(d.getDate() - 1);
  const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await emp.click('[data-aba=corrigir]'); await emp.fill('#ode', iso); assert.equal(await emp.inputValue('#oate'), iso); await foto(emp, 'marcar');
  await emp.click('#foco button'); await emp.getByText('Marcação enviada').waitFor();
  await chefe.click('[data-aba=hoje]'); await chefe.reload(); await chefe.getByText('falta justificada').waitFor(); await chefe.click('[data-ok]'); await chefe.getByText('Pedido aprovado.').waitFor();
  await chefe.click('[data-aba=mes]');

  // Conferência de mês encerrado.
  await chefe.click('[data-mes="-1"]'); await chefe.getByText('Falta justificada').waitFor(); await foto(chefe, 'mes2'); await chefe.click('#conferir'); await chefe.getByText('(empregador) conferiu').waitFor();

  // Em 25/12, o app pede a lista do ano seguinte, já copiada da anterior.
  const ano = +(await chefe.evaluate(() => JSON.stringify(Object.values(localStorage)))).match(/feriados[^{]*\{[^0-9]*(\d{4})/)[1];
  await chefe.clock.setSystemTime(new Date(`${ano}-12-25T12:00:00Z`)); await chefe.reload();
  await chefe.getByText(`Feriados locais de ${ano + 1}`).waitFor(); await chefe.getByText('Feriado: Natal').waitFor(); await foto(chefe, 'natal');
  await chefe.click('[data-ir=feriados]'); await chefe.getByText('cópia do ano anterior').waitFor(); assert.equal(await chefe.inputValue('#ftexto'), '03/02 Alfa');

  await emp.click('[data-aba=ajustes]'); await emp.click('#sair'); await emp.locator('#entrar').waitFor();
  assert.equal(await emp.evaluate(() => Object.keys(localStorage).filter(k => /^ponto:(mes|eu|casa)/.test(k)).length), 0);
  await b.close(); srv.close(); console.log('telas: ok'); process.exit();
})().catch(e => { console.error(e); process.exit(1); });
