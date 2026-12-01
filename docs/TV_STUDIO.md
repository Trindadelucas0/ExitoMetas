# TV Studio

O Studio apresenta sete telas: KPIs de pontualidade, qualidade das entregas, riscos, departamentos, responsáveis, pódio e classificação. A TV recebe o snapshot por SSE, reconecta e usa IndexedDB somente para o último snapshot `IMPORT`. Pódio e classificação filtram `ELIGIBLE`; sem elegíveis exibem **Mês sem vencedor**. A TV não recebe cliente, CNPJ ou tarefa. Antes da primeira publicação, exibe estado vazio.

