# Plano de testes

Após compilar shared e API, execute `node --test scripts/productivity.test.mjs` para validar a regra ponderada e o replay. No Portal, salve os descontos, gere a prévia com um corte explícito, compare o saldo publicado e use o seletor de competências para conferir o reprocessamento.

Unitários cobrem normalização, duplicidade, atualização, indicadores incoerentes, mínimo de cinco, provisório, multa, atraso, aberta vencida, neutralidade de desconsideradas, empate sem volume e limites inclusivos do período. Integração cobre cabeçalho na linha 4, recusa de planilha antiga e restauração do estado local depois de reiniciar. A calibração de `ANALISE INTERNA.xlsx` prova 904 linhas brutas, uma duplicidade, cinco desclassificados e ausência de vencedor. E2E deve validar período → upload → prévia → publicação → reinício → dashboard → ranking → TV.

