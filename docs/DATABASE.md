# Banco de dados

A migration inicial está em `database/migrations/001_initial.sql`. Todas as tabelas de negócio têm `company_id`; as políticas usam `app.company_id`. A role da aplicação não deve ser superusuária nem proprietária das tabelas em produção.

A migration 004 guarda lotes, versões aplicadas, catálogo e snapshots em `productivity_state`, com RLS e bloqueio transacional por empresa. No modo demo, o estado v2 mantém leitura do arquivo v1.

