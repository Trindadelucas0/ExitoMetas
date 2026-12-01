import { Alert, Button, Card, Col, Empty, Progress, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import { Link } from 'react-router-dom';
import ReactECharts from 'echarts-for-react';
import type { RankingEntry } from '@exito/shared';
import { Movement } from '../components/Movement';
import { useDashboardSnapshot } from '../hooks/useDashboardSnapshot';

export function AdminDashboard() {
  const { snapshot, loading } = useDashboardSnapshot();
  const { totals, ranking, departments } = snapshot;
  const classified = ranking.filter((entry) => entry.rankingEligibility === 'ELIGIBLE');
  return <div className="page-stack">
    <div className="page-heading"><div><Typography.Title level={2}>Visão geral</Typography.Title><Typography.Text type="secondary">Acompanhe o que exige atenção antes de publicar a semana.</Typography.Text></div><Link to="/admin/importacoes"><Button type="primary">Importar planilha</Button></Link></div>
    {snapshot.source === 'EMPTY' && <Alert showIcon type="warning" message="Nenhuma planilha publicada" description="Importe e publique a planilha para gerar os KPIs, rankings e telas da TV." action={<Link to="/admin/importacoes"><Button size="small">Importar agora</Button></Link>} />}
    <Row gutter={[16, 16]}>
      <Metric title="Percentual no prazo" value={totals.onTimeRate ?? 0} suffix="%" precision={1} accent="success" />
      <Metric title="Concluídas no prazo" value={totals.onTimeCompleted} suffix="" accent="success" />
      <Metric title="Com multa" value={totals.completedWithFine} suffix="" accent="danger" />
      <Metric title="Concluídas em atraso" value={totals.completedLate} suffix="" accent="danger" />
    </Row>
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={14}><Card loading={loading} title="Pontualidade por departamento" extra={<Tag color="gold">ON_TIME_RATE_V1</Tag>}><ReactECharts style={{ height: 330 }} option={{ grid: { left: 100, right: 30, top: 10, bottom: 30 }, xAxis: { type: 'value', max: 100, splitLine: { lineStyle: { color: '#253043' } } }, yAxis: { type: 'category', inverse: true, data: departments.map(d => d.name) }, series: [{ type: 'bar', data: departments.map(d => d.onTimeRate ?? 0), itemStyle: { color: '#fbbf24', borderRadius: [0, 6, 6, 0] }, barWidth: 18 }], tooltip: { trigger: 'axis' } }} /></Card></Col>
      <Col xs={24} xl={10}><Card title="Situação da competição"><div className="collective-goal"><Progress type="dashboard" percent={totals.onTimeRate ?? 0} strokeColor="#4ade80" trailColor="#253043" size={190} /><Typography.Title level={3}>{totals.onTimeRate?.toFixed(1) ?? 'N/D'}% no prazo</Typography.Title><Typography.Text type="secondary">{totals.classifiedCount} classificados · {totals.provisionalCount} provisórios · {totals.disqualifiedCount} desclassificados</Typography.Text></div></Card></Col>
    </Row>
    <Card title="Liderança atual" extra={<Link to="/admin/rankings">Ver ranking completo</Link>}>
      {classified.length === 0 ? <Empty description="Mês sem vencedor: nenhum participante elegível nesta competência." /> : <Table rowKey="employeeId" pagination={false} scroll={{ x: 780 }} dataSource={classified.slice(0, 5)} columns={[
        { title: 'Posição', dataIndex: 'currentPosition', width: 90, render: (value: number | null) => <strong>#{value}</strong> },
        { title: 'Funcionário', dataIndex: 'displayName', render: (value: string, record: RankingEntry) => <Space direction="vertical" size={0}><strong>{value}</strong><Typography.Text type="secondary">{record.department}</Typography.Text></Space> },
        { title: 'Movimento', render: (_value: unknown, record: RankingEntry) => <Movement entry={record} /> },
        { title: 'No prazo', dataIndex: 'onTimeRate', render: (value: number | null) => value === null ? 'N/D' : <strong>{value.toFixed(1)}%</strong> },
        ...(snapshot.methodology === 'INDIVIDUAL_ON_TIME_V1' ? [{ title: 'Pontos oficiais', dataIndex: 'officialPoints' }] : []),
        ...(snapshot.methodology !== 'ON_TIME_RATE_V1' ? [
          { title: 'Ganhos', dataIndex: 'earnedPoints' }, { title: 'Descontos', dataIndex: 'penaltyPoints' }, { title: 'Saldo', dataIndex: 'netPoints' },
          { title: 'Produtividade ponderada', dataIndex: 'productivityRate', render: (value?: number) => value == null ? 'N/D' : `${value.toFixed(2)}%` },
        ] : []),
        { title: 'Avaliadas', dataIndex: 'completedTasks', responsive: ['md'] },
        { title: 'Ocorrências', responsive: ['md'], render: (_: unknown, record: RankingEntry) => <Tag>{record.fineTasks + record.completedLateTasks + record.openOverdueTasks}</Tag> },
      ]} />}
    </Card>
  </div>;
}

function Metric({ title, value, suffix, precision = 0, accent }: { title: string; value: number; suffix: string; precision?: number; accent?: string }) {
  return <Col xs={12} lg={6}><Card className={`metric-card ${accent ? `metric-card--${accent}` : ''}`}><Statistic title={title} value={value} suffix={suffix} precision={precision} /></Card></Col>;
}

