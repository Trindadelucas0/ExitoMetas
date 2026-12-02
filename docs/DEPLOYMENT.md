# Deploy

Use imagens imutáveis, PostgreSQL e Redis gerenciados ou containers com volumes, HTTPS no proxy e secrets fora do Git. Execute migrations antes da API. Configure health check em `/health`, backup diário e teste de restauração. Nunca publique com `DEMO_MODE=true`.

Para 0.6.0, aplique a migration 004 antes de ligar a API. Em produção, configure `TV_COMPANY_ID` e provisione `TV_DEVICE_TOKEN` no proxy autorizado da TV. O token segue no cabeçalho Authorization do proxy à API.

## VPS do ExitoMetas

- Configure o domínio HTTPS do Portal no túnel com destino `http://127.0.0.1:3820` e o da TV com destino `http://127.0.0.1:3830`. Restrinja os dois domínios a usuários/dispositivos autorizados, pois o Nginx da TV fornece o token do dispositivo ao solicitar o painel.
- Depois de definir os domínios, atualize `APP_ORIGIN` e `TV_ORIGIN` em `/opt/exito-metas/runtime.env` com as URLs HTTPS exatas e reinicie `pm2-exito-metas.service`. O TLS termina no túnel e o cookie de produção continua seguro. O Portal ainda não tem tela de login. O seed do primeiro administrador é uma operação separada, feita com o ambiente de migração e credenciais fornecidas somente no momento da execução.
- O Nginx entrega os builds de Portal e TV. A API usa PM2 em `127.0.0.1:3920`. O PostgreSQL tem container e volume próprios e fica em `127.0.0.1:55432`. O usuário da API tem apenas os privilégios das tabelas necessárias.
- O GitHub Actions valida PRs e pushes com Node 22. O timer `exito-metas-deploy.timer` consulta o GitHub de cinco em cinco minutos e implanta somente a revisão atual de `main` com validação bem-sucedida. O script compila a revisão, aplica as migrations, troca a versão ativa e restaura a versão anterior se a verificação HTTP falhar. Migrações futuras precisam ser compatíveis com a versão anterior para que esse rollback funcione. Os scripts instalados em `/opt/exito-metas` e a configuração do Nginx são administrados no servidor. O resultado fica em `journalctl -u exito-metas-deploy.service`.
- Para conferir a instalação: `/opt/exito-metas/smoke.sh`. Para conferir o serviço: `systemctl status pm2-exito-metas.service`. Planeje o backup do volume de dados antes de iniciar a operação com dados reais.
