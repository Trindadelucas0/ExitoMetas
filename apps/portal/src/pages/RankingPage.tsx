import { Alert, Avatar, Card, Col, Empty, Progress, Row, Select, Segmented, Space, Table, Tag, Typography } from 'antd';
import { CrownFilled, TeamOutlined } from '@ant-design/icons';
import { useEffect, useState } from 'react';
import type { DashboardSnapshot, RankingEntry } from '@exito/shared';
import { Movement } from '../components/Movement';
import { useDashboardSnapshot } from '../hooks/useDashboardSnapshot';

export function RankingPage() {
  const [scope, setScope] = useState<string>('Geral');
  const [view, setView] = useState<string>('Classificados');
  const { snapshot: latest } = useDashboardSnapshot();
  const [period, setPeriod] = useState('');
  const [periods, setPeriods] = useState<string[]>([]);
  const [history, setHistory] = useState<{ period: string; snapshot: DashboardSnapshot }>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const path = period ? `?period=${encodeURIComponent(period)}` : '';
    fetch(`/api/v1/ranking-periods${path}`, { signal: controller.signal }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message);
      if (period) setHistory({ period, snapshot: body.data });
      else setPeriods(body.data);
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err.message || 'Falha ao consultar competências.'); });
    return () => controller.abort();
  }, [period, latest.updatedAt]);
  const snapshot = period && history?.period === period ? history.snapshot : latest;
  const weighted = snapshot.methodology === 'WEIGHTED_PRODUCTIVITY_V1';
  const individual = snapshot.methodology === 'INDIVIDUAL_ON_TIME_V1';
  const officialPoints = { title: 'Pontos oficiais', dataIndex: 'officialPoints', render: (value?: number | null) => value ?? '—' };
  const scoped = scope === 'Geral' ? snapshot.ranking : snapshot.ranking.filter(item => item.department === scope);
  const data = scoped.filter((item) => item.rankingEligibility === (view === 'Classificados' ? 'ELIGIBLE' : view === 'Desclassificados' ? 'DISQUALIFIED' : 'PROVISIONAL'));
  return <div className="page-stack">
    <div className="page-heading"><div><Typography.Title level={2}>Ranking mensal</Typography.Title><Typography.Text type="secondary">{weighted ? 'Classificação pelo saldo de pontos da competência.' : 'Classificação pelo percentual de tarefas concluídas no prazo.'}</Typography.Text></div><Tag color="gold">{weighted ? 'Produtividade ponderada' : 'Pontualidade'}</Tag></div>
    {error && <Alert type="error" message={error} />}
    <Select aria-label="Competência" value={period} onChange={(next: string) => { setError(''); setScope('Geral'); setView('Classificados'); setPeriod(next); }}
      options={[{ value: '', label: 'Competência atual' }, ...periods.map((value) => ({ value, label: value.split(':').map((date) => date.split('-').reverse().join('/')).join(' a ') }))]} />
    {period && history?.period !== period ? <p>{error ? 'Competência indisponível.' : 'Carregando competência…'}</p> : <>
    <Space wrap><Segmented value={view} onChange={setView} options={['Classificados', 'Desclassificados', 'Provisórios']} /><Segmented value={scope} onChange={setScope} options={['Geral', ...snapshot.departments.map(d => d.name)]} /></Space>
    {view === 'Classificados' && (data.length === 0 ? <Card><Empty description="Mês sem vencedor: nenhum participante elegível." /></Card> : <Row gutter={[16, 16]} className="podium-row">{data.filter((entry) => (entry.currentPosition ?? Infinity) <= 3).map((entry) => <Col xs={24} md={8} key={entry.employeeId}><Card className={`podium-card podium-card--${entry.currentPosition}`}><div className="podium-rank">{entry.currentPosition === 1 && <CrownFilled />} #{entry.currentPosition}</div><Avatar size={72} icon={<TeamOutlined />} /><Typography.Title level={3}>{entry.displayName}</Typography.Title><Typography.Text type="secondary">{entry.department}</Typography.Text><strong className="podium-score">{weighted ? `${entry.productivityRate?.toFixed(2)}% de produtividade` : `${entry.onTimeRate?.toFixed(2)}% das conclusões no prazo`}</strong><Movement entry={entry} /></Card></Col>)}</Row>)}
    <Card><Table scroll={{ x: weighted || individual ? 980 : 550 }} rowKey="employeeId" dataSource={data} pagination={false} columns={view === 'Desclassificados' ? [
      { title: 'Responsável', render: (_value: unknown, item: RankingEntry) => <Space><Avatar>{item.displayName[0]}</Avatar><span><strong>{item.displayName}</strong><br/><Typography.Text type="secondary">{item.department}</Typography.Text></span></Space> },
      { title: 'Motivos', dataIndex: 'disqualificationReasons', render: (values: string[]) => <Space wrap>{values.map((value) => <Tag color="red" key={value}>{reasonLabel(value)}</Tag>)}</Space> },
      { title: 'Multas', dataIndex: 'fineTasks' }, { title: 'Atrasadas', dataIndex: 'completedLateTasks' }, { title: 'Abertas vencidas', dataIndex: 'openOverdueTasks' },
      ...(individual ? [
        { title: 'Conclusões avaliadas', dataIndex: 'completedTasks' },
        { title: '% apurado', dataIndex: 'onTimeRate', render: (value: number | null) => value == null ? 'N/D' : `${value.toFixed(2)}%` },
        officialPoints,
      ] : []),
    ] : [
      { title: '#', dataIndex: 'currentPosition', width: 70 },
      { title: 'Participante', render: (_value: unknown, item: RankingEntry) => <Space><Avatar>{item.displayName[0]}</Avatar><span><strong>{item.displayName}</strong><br/><Typography.Text type="secondary">{item.department}</Typography.Text></span></Space> },
      { title: 'Movimento', render: (_value: unknown, item: RankingEntry) => <Movement entry={item} /> },
      { title: 'No prazo', dataIndex: 'onTimeRate', responsive: ['md'], render: (value: number | null) => <Progress percent={value ?? 0} size="small" /> },
      { title: 'Avaliadas', dataIndex: 'completedTasks', responsive: ['lg'] },
      { title: 'Situação', dataIndex: 'rankingEligibility', render: (value: string) => <Tag color={value === 'ELIGIBLE' ? 'green' : 'blue'}>{value === 'ELIGIBLE' ? 'Classificado' : 'Provisório'}</Tag> },
      ...(individual ? [officialPoints] : []),
      ...(weighted || individual ? [
        { title: 'Ganhos', dataIndex: 'earnedPoints' }, { title: 'Descontos', dataIndex: 'penaltyPoints' },
        { title: 'Saldo', dataIndex: 'netPoints' },
        { title: 'Produtividade ponderada', dataIndex: 'productivityRate', render: (value?: number) => value == null ? 'N/D' : `${value.toFixed(2)}%` },
      ] : [{ title: 'Score', dataIndex: 'score', render: (value: number | null) => value === null ? 'N/D' : `${value.toFixed(1)}%` }]),
    ]} /></Card>
    </>}
  </div>;
}

function reasonLabel(value: string) {
  return ({ MULTA: 'Concluída com multa', CONCLUSAO_ATRASADA: 'Concluída em atraso', TAREFA_ABERTA_FORA_PRAZO: 'Aberta fora do prazo' } as Record<string, string>)[value] ?? value;
}

