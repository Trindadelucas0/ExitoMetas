# API

Prefixo `/api/v1`. Respostas usam `{ success, data }` ou `{ success:false, error:{ code, message } }`. Rotas mutáveis validam origem; importação exige Admin/Gestor para prévia e Admin para publicação.

A prévia recebe `dataThrough` (AAAA-MM-DD) e `mode` (`normal` ou `reprocess`), e retorna `projectedRanking`, `newTypes` e `ruleVersion`. Admin e Gestor consultam `GET /point-rules`, `GET /imports/cutoff` e `GET /ranking-periods`. Para consultar um resultado específico, envie `?period=início:fim`. Só Admin pode gravar a versão da regra via `PATCH /point-rules`.

A prévia e o snapshot identificam a metodologia. Em `INDIVIDUAL_ON_TIME_V1`, `officialPoints` é zero para desclassificados e nulo para provisórios. A posição usa `score` (percentual para classificados e nulo nas demais situações).

