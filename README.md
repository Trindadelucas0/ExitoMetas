# Êxito League

Plataforma web de performance e gamificação para importações semanais de tarefas, ranking mensal por pontualidade e apresentação automática em televisões.

## Aplicações

- `apps/portal`: Admin e Área do Funcionário com React, Vite e Ant Design.
- `apps/tv`: experiência 16:9 para televisões, com rotação automática e último snapshot em IndexedDB.
- `apps/api`: API Fastify, autenticação, importação `.xlsx`, publicação e SSE.
- `packages/shared`: contratos, normalização, deduplicação, score e ranking.
- `database`: migrations PostgreSQL com isolamento por empresa.

## Executar localmente

1. Copie `.env.example` para `.env` e altere os valores locais.
2. Execute `npm install --foreground-scripts`.
3. Para infraestrutura completa, execute `docker compose up -d` e `npm run db:migrate`.
4. Para executar sem banco, mantenha `DEMO_MODE=true` e execute `npm run dev`. O painel começa vazio e só recebe KPIs após a publicação de uma planilha com as três colunas de desempenho. A publicação local fica em `.data/`, fora do Git, e volta automaticamente depois de reiniciar.
5. Portal: `http://localhost:5173`. TV: `http://localhost:5174`. API: `http://localhost:3333`.

No Windows, `npm run dev` limpa automaticamente instâncias antigas do próprio Êxito League antes de iniciar. Portal e TV aguardam a API responder em `/health`, evitando erros de proxy durante a inicialização. Use `npm run dev:stop` para encerrá-las manualmente.

Não use as credenciais padrão do Docker Compose em produção. Consulte [DOCUMENTACAO-SISTEMA.md](DOCUMENTACAO-SISTEMA.md) e [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

