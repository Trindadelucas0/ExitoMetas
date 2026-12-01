# AppFlow

```mermaid
flowchart LR
  U[Selecionar período e enviar planilha mensal] --> V[Validação]
  V -->|pendência| C[Correção de alias/status]
  C --> V
  V -->|aprovado| P[Publicação]
  P --> T[Tarefas e ledger]
  T --> R[Snapshot do ranking]
  R --> A[Portal]
  R --> TV[TV]
```

