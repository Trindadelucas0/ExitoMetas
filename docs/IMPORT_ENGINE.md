# Motor de importação

O parser aceita somente `.xlsx`, procura o cabeçalho nas 25 primeiras linhas, normaliza nomes e preserva códigos/CNPJ como texto. As colunas `No prazo?`, `Concluída com Multa` e `Concluída em Atraso` são obrigatórias e aceitam somente Sim/Não. O Admin seleciona `periodStart` e `periodEnd`; o snapshot usa vencimentos dentro desse intervalo inclusivo. O motor cria `identityKey` sem status e responsável, `rowFingerprint` com o estado observado e uma prévia bloqueante. Duplicidades exatas são exibidas e ignoradas. No demo, estado e hashes publicados são persistidos em `.data/`, fora do Git.

A resposta da prévia usa `rawPerformance` para conferir todas as marcações lidas do arquivo, inclusive duplicidades e tarefas desconsideradas. `performance` preserva a contagem depois da deduplicação. `projectedTotals` é calculado sobre uma cópia das tarefas incrementais e com o mesmo motor do snapshot. A projeção aplica período, deduplicação e exclusão das desconsideradas sem alterar o estado antes da publicação.

Para a pontuação ponderada, `projectedRanking` usa os lotes da competência e a primeira conclusão observada por identidade. Publicar compara a revisão com a da prévia. Para o procedimento de operação e reprocessamento, consulte a seção 8 de `DOCUMENTACAO-SISTEMA.md`.

