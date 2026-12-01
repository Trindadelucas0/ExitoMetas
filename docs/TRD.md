# TRD — Decisões técnicas

Monorepo web-first: Portal e TV consomem API Fastify; a API aplica validação, autorização e regras; PostgreSQL persiste dados com RLS. Processos pesados evoluem para worker BullMQ/Redis. Contratos de domínio ficam em `packages/shared`.

O modo de demonstração usa armazenamento de importações em memória e dados explicitamente rotulados. Produção exige PostgreSQL e deve substituir o `ImportStore` pelo repositório transacional documentado em `docs/IMPLEMENTATION_PLAN.md`.

