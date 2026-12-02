# Êxito League — Documentação do Sistema

| Item | Valor |
|---|---|
| Versão | 0.6.1 — Pontualidade individual |
| Última atualização | 01/12/2026 — classificação pelo percentual individual de conclusões no prazo |
| Fonte oficial | Este arquivo |

## 1. Como usar este documento

Este arquivo é a fonte oficial do comportamento implementado. Os arquivos em `docs/` detalham decisões técnicas e devem apontar para estas regras, sem criar uma segunda regra de negócio.

## 2. Tecnologias utilizadas

React + Vite + Ant Design no Portal; React + ECharts + Motion na TV; Fastify na API; PostgreSQL e Redis na infraestrutura. O monorepo usa TypeScript e contratos compartilhados.

### 2.1 Histórico de versões

| Versão | Nome | Mudança |
|---|---|---|
| 0.1.0 | MVP operacional | Importação semanal incremental, prévia, publicação, score, rankings, Portal, Área do Funcionário e TV |
| 0.2.0 | KPIs da planilha | Remove dados fictícios, gera o painel/TV da publicação, adiciona atrasos e impede Admin de aparecer como funcionário |
| 0.3.0 | Pontualidade mensal | Exige os três indicadores do relatório, classifica pelo percentual no prazo e desclassifica multa, atraso ou aberta fora do prazo |
| 0.4.0 | Período mensal | Substitui competência fixa por data inicial/final inclusivas e preserva a publicação local após reiniciar |
| 0.4.1 | Período mensal | Encerra instâncias antigas do próprio projeto antes do `npm run dev` e evita conflito na porta 3333 |
| 0.4.2 | Período mensal | Aguarda a saúde da API antes de iniciar Portal e TV e evita recusas temporárias do proxy |
| 0.5.0 | Navegação manual na TV | Permite avançar e voltar as sete telas com as setas do teclado na versão para PC |
| 0.5.1 | Indicadores reconciliados | Explica a diferença entre o arquivo e o painel e separa as ocorrências por responsável |
| 0.6.0 | Produtividade ponderada | Pesos por tarefa, data de corte, descontos e reprocessamento |
| 0.6.1 | Pontualidade individual | Pódio pelo percentual de conclusões no prazo e pontuação oficial zerada por ocorrência |

## 3. Mapa de telas e conexões

| Tela | Rota | Papel | Conexão |
|---|---|---|---|
| Visão geral | `/admin` | Admin/Gestor | KPIs, prazos, departamentos e liderança da última planilha publicada |
| Importações | `/admin/importacoes` | Admin/Gestor | Upload, período inicial/final, prévia e publicação |
| Rankings | `/admin/rankings` | Admin/Gestor | Classificados, desclassificados e provisórios por competência |
| Regras de pontuação | `/admin/regras` | Admin edita, Gestor consulta | Pesos e descontos |
| TV Studio | `/admin/tv-studio` | Admin | Playlist e dispositivo |
| League TV | aplicação `apps/tv` | Dispositivo | KPIs gerais, status, prazos, departamentos, responsáveis, pódio e classificação |

## 4. Papéis e acesso

- `SUPERADMIN`: administração multiempresa futura.
- `ADMIN`: configura e publica importações e TVs. A conta administrativa não é participante, não recebe XP e não entra no ranking.
- `MANAGER`: consulta indicadores e prepara importações; publicação final é exclusiva do Admin.
- `EMPLOYEE`: acessa o próprio desempenho.
- Dispositivo de TV: usa token próprio e nunca recebe dados de clientes.

No backend, autenticação não substitui autorização. Todo acesso de negócio deve incluir empresa e papel.

## 5. API e onde olhar no código

| Contrato | Comportamento | Código |
|---|---|---|
| `GET /health` | Saúde da API | `apps/api/src/server.ts` |
| `POST /api/v1/auth/login` | Cria sessão segura | `apps/api/src/auth.ts` |
| `POST /api/v1/imports/preview` | Lê e valida `.xlsx`; retorna as marcações do arquivo e `projectedTotals` com a projeção do painel | `apps/api/src/excel-parser.ts`, `apps/api/src/import-store.ts`, `packages/shared/src/import-engine.ts` |
| `POST /api/v1/imports/:id/publish` | Publica carga preparada | `apps/api/src/import-store.ts` |
| `GET /api/v1/dashboard` | Retorna somente o último snapshot publicado | `apps/api/src/server.ts`, `packages/shared/src/snapshot.ts` |
| `GET/PATCH /api/v1/point-rules` | Lê o catálogo e salva uma versão dos pesos e descontos | `apps/api/src/server.ts`, `apps/api/src/import-store.ts` |
| `GET /api/v1/imports/cutoff`, `GET /api/v1/ranking-periods` | Consulta o último corte e as competências publicadas | `apps/api/src/server.ts` |
| `GET /api/v1/tv/events` | Entrega snapshots por SSE | `apps/api/src/server.ts` |
| Score e ranking | Calcula score e movimento | `packages/shared/src/scoring.ts` |

## 6. Telas e fluxos

### 6.1 Importação mensal por período

| Campo | Regra |
|---|---|
| Período da competição | Data inicial e final obrigatórias; ambas são inclusivas |
| Dados atualizados até | Obrigatório no popup; informa o corte do arquivo e mostra o último corte publicado |
| Planilha | Um arquivo `.xlsx`, dentro do limite configurado |
| Cabeçalho | Localizado automaticamente nas 25 primeiras linhas; no relatório atual está na linha 4, com dados a partir da linha 6 |
| Colunas de desempenho | `Tarefa - No prazo?`, `Tarefa - Concluída com Multa` e `Tarefa - Concluída em Atraso` são obrigatórias |
| Modo | Incremental mensal |
| Publicar | Só habilitado sem status desconhecido, identidade ambígua ou combinação incoerente dos indicadores |

Fluxo: selecionar início e fim → selecionar arquivo → analisar → conferir contagens e pendências → publicar. Somente vencimentos dentro do intervalo entram no snapshot. Repetições exatas do mesmo arquivo ou linha não podem duplicar tarefas.

A prévia separa dois conjuntos. **Dados lidos do arquivo** mostram as marcações encontradas, inclusive em tarefas desconsideradas, para conferência da extração. **Dados considerados no painel** projetam o resultado da publicação depois do período, da deduplicação, da consolidação incremental e da exclusão das tarefas desconsideradas. A projeção usa o mesmo cálculo do snapshot e não grava dados antes de publicar.

No modo de demonstração, a publicação é preservada em `.data/import-store.json`, arquivo local ignorado pelo Git. Ele contém dados operacionais da planilha e deve permanecer restrito à máquina. Em produção, a persistência oficial continua sendo PostgreSQL.

### 6.2 Ranking mensal por pontualidade individual

Em `INDIVIDUAL_ON_TIME_V1`, a posição usa o percentual de concluídas no prazo sobre as conclusões válidas da própria pessoa. Abertas ainda no prazo e desconsideradas ficam fora do denominador. Com zero conclusões, o colaborador fica provisório. A partir de uma conclusão, a pessoa participa se não tiver ocorrência desclassificatória. Uma multa, uma conclusão atrasada ou uma aberta fora do prazo zera os pontos oficiais e deixa o participante sem posição. O Portal exibe o percentual apurado para conferência. Empates compartilham posição. Sem classificados, Portal e TV mostram **Mês sem vencedor**.

Todos usam a mesma escala oficial de 1.000 pontos, correspondente a 100%. O volume não desempata. A produtividade ponderada continua disponível para acompanhamento, com o mesmo catálogo de pesos para todos. O percentual oficial usa as marcações do relatório, e a produtividade ponderada usa as datas de corte.

#### Metodologia anterior `WEIGHTED_PRODUCTIVITY_V1`

Em `WEIGHTED_PRODUCTIVITY_V1`, cada colaborador dispõe de 1.000 pontos potenciais por competência. Cada tipo ativo recebe sua proporção na soma dos pesos ativos do colaborador, dividida entre as ocorrências deduplicadas no relatório. Os 25 códigos e pesos iniciais vêm da planilha de gamificação. Tipos novos recebem peso 1 e são cadastrados ao publicar. Tipos inativos e tarefas desconsideradas ficam fora dos pontos e descontos.

O primeiro corte com a tarefa concluída vale como data de conclusão observada. Antes do vencimento, a ocorrência rende 100%; no dia, 80%; depois, zero. Abertas rendem zero. Os três descontos em pontos por ocorrência (multa, conclusão atrasada e aberta fora do prazo) devem ser informados por Admin, inclusive quando o valor for zero. A produtividade é `(ganhos − descontos) ÷ 1.000 × 100` e pode ser negativa. Colaboradores com tarefas ativas participam sem mínimo e sem desclassificação automática. Empates no saldo em duas casas compartilham posição.

Selecione um intervalo dentro de um mês e repita o mesmo início e fim em todos os cortes daquela competência. O modo normal fixa a regra na primeira publicação. O reprocessamento usa a regra atual, reaplica lotes cronologicamente e permite substituir o arquivo no mesmo corte. O replay depende dos arquivos reenviados e das datas de corte originais.

#### Metodologia legada `ON_TIME_RATE_V1`

O score é `tarefas concluídas no prazo ÷ tarefas concluídas válidas × 100`. O volume não dá vantagem: cinco entregas pontuais e dez entregas pontuais resultam em 100%. Empates compartilham posição e não são desempatados por quantidade.

Participa quem possui pelo menos cinco tarefas concluídas válidas na competência, não é Admin, está visível e não possui ocorrência desclassificatória. Uma multa, uma conclusão atrasada ou uma tarefa aberta marcada fora do prazo desclassifica o responsável somente naquele mês. Tarefa desconsiderada não pontua nem desclassifica. Com menos de cinco conclusões e sem ocorrência, o responsável fica provisório. Desclassificados e provisórios não recebem posição. Se não houver elegível, o resultado oficial é **Mês sem vencedor**.

Os motivos gravados são `MULTA`, `CONCLUSAO_ATRASADA` e `TAREFA_ABERTA_FORA_PRAZO`. Sem data real de conclusão, o sistema não calcula dias de antecedência.

### 6.3 TV

A TV gira automaticamente entre sete composições implementadas: KPIs de pontualidade, qualidade das entregas, riscos da competência, departamentos, responsáveis, pódio e classificação. No PC, `→` avança e `←` volta, com retorno circular entre a primeira e a última tela; a navegação manual reinicia o tempo da rotação automática. Todos os valores vêm do último arquivo publicado; não há missão, recompensa, nomes ou números fictícios. Ao perder conexão, mantém somente o último snapshot real salvo em IndexedDB. Clique na tela pausa ou retoma a rotação.

KPIs publicados: percentual geral no prazo, concluídas no prazo, concluídas em atraso, concluídas com multa, abertas fora do prazo, classificados, provisórios e desclassificados. Pódio e classificação usam somente elegíveis. Quando todos forem desclassificados, ambas mostram **Mês sem vencedor**. Cliente, CNPJ e nome de tarefa não integram o contrato da TV.

Na tela **Pontualidade por responsável**, cada pessoa exibe separadamente **No prazo**, **Multas**, **Concluídas em atraso**, **Abertas fora do prazo** e **Taxa**. Os valores consolidam todos os departamentos associados ao nome normalizado do responsável. Tarefas desconsideradas não entram nesses indicadores.

## 7. Regras de negócio

1. A carga mensal é incremental: ausência não exclui nem conclui uma tarefa.
2. A identidade exclui status e responsável para permitir mudança e transferência.
3. Identidade: empresa + código do cliente + departamento normalizado + tarefa normalizada + vencimento.
4. Valores originais permanecem disponíveis no payload de origem; normalizados servem a comparação.
5. `Desconsideradas` não entram no denominador padrão.
6. Sem tarefas concluídas válidas, o indicador é `N/D`, não zero.
7. `No prazo?` é a classificação oficial da origem; sem data efetiva de conclusão não se afirmam dias de antecedência.
8. A primeira publicação deve ser baseline sem XP retroativo por padrão.
9. Nome e foto na TV dependem de consentimento; o fallback é nome de exibição e avatar.
10. Cliente, CNPJ e tarefa nunca são dados públicos da TV.
11. Usuário e funcionário são entidades separadas; criar ou autenticar um `ADMIN` nunca cria participante no ranking.
12. O snapshot guarda a metodologia e a versão por competência. Reprocessamento é explícito e afeta o intervalo escolhido.
13. Combinações inválidas bloqueiam publicação: no prazo junto com multa/atraso; concluída fora do prazo sem exatamente uma categoria; aberta com multa/atraso; valor diferente de Sim/Não.
14. O início e o fim do período são inclusivos. Os lotes ponderados guardam as tarefas válidas dentro da competência.
15. Reiniciar a API restaura as competências publicadas. Repetir o mesmo arquivo e corte não duplica ocorrências.
16. A contagem bruta da prévia pode ser maior que a contagem projetada do painel quando houver marcações em tarefas desconsideradas; essa diferença deve permanecer visível e explicada.

## 8. Como usar o sistema

### Administrador

Em **Regras de pontuação**, confira os pesos e salve os três descontos. Em **Importações**, selecione o período e o arquivo, clique em **Analisar planilha**, informe **Dados atualizados até** e gere a prévia. Confira os tipos novos e a produtividade antes de publicar. Para arquivos antigos escolha **Reprocessar competência** e informe o corte original. Consulte os resultados em **Rankings**, selecionando a competência.

Para aplicar a pontualidade individual a uma competência já publicada com a metodologia ponderada, envie o mesmo relatório em **Reprocessar competência** com o período e o corte originais. Confira **Classificação e produtividade projetadas** e publique. O reprocessamento grava a nova metodologia mesmo quando o arquivo, o corte e a versão dos pesos forem idênticos.

1. Entre no Portal e abra **Importações**.
2. Em **Período da competição**, selecione a data inicial e a data final do mês.
3. Arraste a planilha `.xlsx` e clique em **Analisar planilha**.
   No popup, informe o corte real do relatório e clique em **Gerar prévia**.
4. Em **Dados lidos do arquivo**, confira se as marcações extraídas correspondem ao relatório de origem.
5. Em **Dados considerados no painel**, confira as concluídas no prazo, multas, conclusões em atraso, abertas fora do prazo e o total de desconsideradas excluídas.
6. Corrija os bloqueios indicados.
7. Clique em **Publicar competência e atualizar ranking**.
8. Abra **Visão geral** e **Rankings**; use as abas **Classificados**, **Desclassificados** e **Provisórios** para auditar o resultado.
9. Use a conta administrativa somente para gestão; ela não aparece no pódio ou na classificação.

### Televisão

Abra a aplicação TV em tela cheia. A programação avança automaticamente. No PC, pressione `→` para avançar e `←` para voltar; na última tela, avançar retorna à primeira, e na primeira, voltar abre a última. Na tela de responsáveis, leia separadamente as conclusões em atraso e as tarefas abertas fora do prazo; os números consolidam todos os departamentos e excluem tarefas desconsideradas. Clique na tela para pausar ou retomar a rotação. Em indisponibilidade, o cabeçalho mostra `SNAPSHOT OFFLINE`.

## 9. Checklist de validação

- `ANALISE INTERNA.xlsx` deve resultar em 904 linhas brutas, 903 únicas e uma duplicidade excedente.
- As linhas brutas devem conter 779 concluídas, 47 abertas, 78 desconsideradas, 521 marcadas no prazo, 248 com multa e 124 concluídas em atraso.
- Depois da deduplicação, o snapshot deve conter 778 concluídas e 520 marcadas no prazo; multas e atrasos permanecem 248 e 124 no arquivo, mas tarefas desconsideradas não entram no ranking.
- A projeção do painel deve mostrar 456 concluídas no prazo, 214 concluídas com multa, 108 concluídas em atraso, 11 abertas fora do prazo e 78 desconsideradas excluídas.
- Gabriel Henrique deve mostrar 35 no prazo, 102 multas, 65 concluídas em atraso, 3 abertas fora do prazo e taxa de 17,3%; o cartão não pode somar as duas categorias sob “Atrasos”.
- Na calibração legada, os cinco responsáveis devem ficar desclassificados e a competência deve mostrar **Mês sem vencedor**.
- O período 01/11/2026 a 30/11/2026 deve incluir os 904 registros brutos da planilha atual.
- Reiniciar a API local deve manter o snapshot publicado. Reimportar o mesmo arquivo e corte não deve duplicar o lote.
- Reimportar o mesmo arquivo não pode duplicar tarefas.
- `Abertas → Concluídas` deve ser atualização da mesma identidade.
- Status desconhecido deve bloquear publicação.
- Score sem denominador deve ser `N/D`.
- Na pontualidade individual, uma aberta no prazo mantém o percentual. Uma aberta com `No prazo? = Não` zera os pontos oficiais e exclui a posição.
- Uma conclusão válida basta para participar. Empate de percentual compartilha posição, independentemente do volume.
- A conta `ADMIN` não pode aparecer como participante da classificação.
- Antes da primeira publicação, Portal e TV devem mostrar estado vazio, nunca dados fictícios.
- Outro tenant não pode ler ou alterar o recurso.

## 10. Segurança

Sessões usam cookie `HttpOnly`, `SameSite=Strict` e `Secure` em produção. Senhas usam Argon2id. A API valida origem, MIME, extensão, tamanho, campos e papéis. O banco possui RLS nas tabelas de negócio. Segredos ficam apenas no ambiente.

## 11. Deploy e ambiente

Produção exige `DATABASE_URL`, `DEMO_MODE=false`, HTTPS, segredo de sessão aleatório, credenciais próprias e migrations executadas antes da aplicação. Consulte `docs/DEPLOYMENT.md`.

Na VPS, o Portal usa `127.0.0.1:3820` e a TV usa `127.0.0.1:3830` como origens locais do túnel HTTPS. A API roda no PM2 e o workflow do GitHub Actions valida as mudanças e implanta a branch `main`.

### Desenvolvimento no Windows

Execute `npm run dev`. Antes de iniciar, o projeto verifica as portas 3333, 5173 e 5174 e encerra somente processos antigos reconhecidos como API ou Vite do Êxito League. Depois, inicia a API e só libera Portal e TV quando `GET /health` responder; se a API não ficar pronta em 30 segundos, a inicialização falha com mensagem clara. Se outro programa estiver usando uma dessas portas, a inicialização para com mensagem segura. Para encerrar manualmente os servidores do projeto, execute `npm run dev:stop`.

Em modo demo, a API inicia sem carregar o Argon2. O módulo é carregado quando o login com senha precisa verificar o hash. Para conferir apenas a API, execute `npm run build -w @exito/shared`, depois `npm run dev -w @exito/api` e acesse `http://localhost:3333/health`. Portal e TV precisam de um ambiente em que o Vite possa carregar o Rolldown e resolver os arquivos do projeto.

No Linux ou WSL, use uma cópia do projeto com dependências instaladas pelo npm nesse mesmo ambiente. Execute `npm ci` e depois `npm run dev`. A limpeza automática de portas é específica do Windows. No Linux, encerre a sessão de desenvolvimento com Ctrl+C.

## 12. Ao atualizar este documento

Toda alteração de tela, rota, regra, permissão, campo ou fluxo deve atualizar esta fonte, o guia de uso e o histórico de versão na mesma entrega.

