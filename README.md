# Ponto

App de ponto para trabalho doméstico, instalado na tela inicial do iPhone. Usa GitHub Pages, login Google e Firestore, nos planos gratuitos.

- Jornada de segunda a sexta, cadastrada no app. O que passa dela é extra. Jornada diária acima de 8h pressupõe acordo escrito de compensação.
- A empregada bate no iPhone dela ou no de casa, com a mesma conta. Cada batida indica o aparelho.
- Com internet, vale a hora do servidor. Sem internet, a batida fica guardada e vai com a hora do celular, sinalizada.
- O GPS é lido só na batida. O banco guarda a distância até a casa, não as coordenadas de quem bate. Fora do raio, a batida é aceita e sinalizada.
- Batidas não são editadas nem apagadas pelo app. Correção é outro registro, com motivo e decisão da outra parte.
- Feriados nacionais já vêm no app. Os estaduais e municipais são gravados por ano em Ajustes; a partir de 25/12, o app pede a conferência da lista do ano seguinte, copiada da anterior. Férias, faltas e folgas são marcados na aba Corrigir e dependem da aprovação da outra parte.
- Tolerância da CLT, art. 58, § 1º: variações de até 5 minutos por batida, no máximo 10 por dia, não contam. Passando disso, o dia inteiro é contado minuto a minuto. As batidas nunca são arredondadas.
- Horários no fuso `America/Fortaleza`.

**Nunca salve no repositório** nomes, e-mails, horários reais ou o endereço. Eles ficam só no Firebase.

## Instalação

### 1. Firebase
1. Em console.firebase.google.com, crie um projeto só para o ponto.
2. **Authentication > Método de login**: ative **só o Google**.
3. **Authentication > Configurações > Domínios autorizados**: adicione `SEU-USUARIO.github.io`.
4. **Firestore Database**: crie o banco em modo de produção, na região `southamerica-east1` (São Paulo).
5. **Firestore Database > Regras**: cole `firestore.rules`, troque os dois e-mails **ali no console**, em minúsculas, e publique. Sem a troca, ninguém entra.
6. **Configurações do projeto > Seus aplicativos**: crie um app Web e copie `apiKey`, `authDomain`, `projectId` e `appId` para `docs/config.js`. Esses quatro valores são públicos por natureza.

### 2. GitHub Pages
**Settings > Pages**: branch `main`, pasta `/docs`. No plano gratuito, o repositório precisa ser público.

### 3. Nos iPhones
1. Abra o endereço no Safari e use **Compartilhar > Adicionar à Tela de Início**. Entre pela tela inicial.
2. Com a conta do empregador, dentro de casa, em **Ajustes**: defina o local e cadastre a jornada.
3. No iPhone de casa, com a conta da empregada: **Ajustes > Qual iPhone é este? > iPhone de casa**.
4. Permita a localização, com **Localização Exata** ligada.

### 4. Antes do uso oficial
Teste alguns dias em paralelo com o papel. Depois, no console do Firestore, apague as coleções `batidas`, `correcoes`, `ocorrencias`, `decisoes` e `conferencias`. Faça isso **uma única vez**: não há como desfazer.

## Limites conhecidos
- Quem administra o projeto Firebase consegue alterar dados pelo console. Por isso, todo mês os dois devem conferir, salvar o PDF e assinar.
- O GPS pode ser burlado, e a distância é calculada no aparelho: é indício, não prova absoluta.
- Batidas guardadas sem internet só são enviadas com o app aberto.
- O fechamento do mês é uma estimativa bruta, só para o empregador: não calcula INSS, imposto de renda, FGTS, férias nem 13º. A folha oficial é a do eSocial.
- O plano gratuito não tem backup automático: guarde os PDFs mensais.

## Testes
`npm install && npm test` exige Node 24.12+ e Java 25 (emulador do Firebase). Com Playwright, `TELA=1 npm test` também testa as telas. A janela real de login do Google só pode ser testada no endereço publicado.
