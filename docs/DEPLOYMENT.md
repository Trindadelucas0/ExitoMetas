# Deploy

Use imagens imutáveis, PostgreSQL e Redis gerenciados ou containers com volumes, HTTPS no proxy e secrets fora do Git. Execute migrations antes da API. Configure health check em `/health`, backup diário e teste de restauração. Nunca publique com `DEMO_MODE=true`.

Para 0.6.0, aplique a migration 004 antes de ligar a API. Em produção, configure `TV_COMPANY_ID` e provisione `TV_DEVICE_TOKEN` no proxy autorizado da TV. O token segue no cabeçalho Authorization do proxy à API.
