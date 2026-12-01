import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { AnimatePresence, motion } from 'motion/react';
import ReactECharts from 'echarts-for-react';
import { emptySnapshot, type DashboardSnapshot, type RankingEntry } from '@exito/shared';
import { adjacentSlideIndex } from './slide-navigation';
import { responsibleMetrics } from './responsible-metrics';
import { loadSnapshot, saveSnapshot } from './snapshot-store';
import './tv.css';

const slides = ['overview', 'status', 'deadlines', 'departments', 'responsibles', 'podium', 'ranking'] as const;

function TvApp() {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(emptySnapshot);
  const [connected, setConnected] = useState(false);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    loadSnapshot().then((saved) => saved?.source === 'IMPORT' && setSnapshot(saved)).catch(() => undefined);
    const source = new EventSource('/api/v1/tv/events');
    source.addEventListener('snapshot', (event) => {
      const next = JSON.parse((event as MessageEvent).data) as DashboardSnapshot;
      setSnapshot(next);
      if (next.source === 'IMPORT') saveSnapshot(next).catch(() => undefined);
      setConnected(true);
    });
    source.addEventListener('heartbeat', () => setConnected(true));
    source.onerror = () => setConnected(false);
    return () => source.close();
  }, []);
  useEffect(() => {
    if (paused) return;
    const timer = window.setTimeout(() => setIndex((value) => adjacentSlideIndex(value, slides.length, 1)), 12_000);
    return () => window.clearTimeout(timer);
  }, [index, paused]);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      setIndex((value) => adjacentSlideIndex(value, slides.length, direction));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  const slide = slides[index]!;
  return <main className="tv-shell" onClick={() => setPaused((value) => !value)}>
    <header className="tv-header"><Brand /><div className="tv-season"><strong>{snapshot.season}</strong><span>{snapshot.referenceLabel}</span></div><div className={`connection ${connected ? 'online' : 'offline'}`}><i />{connected ? 'DADOS ATUALIZADOS' : 'SNAPSHOT OFFLINE'}</div></header>
    <AnimatePresence mode="wait"><motion.section key={slide} className="tv-stage" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }} transition={{ duration: .55 }}>
      {snapshot.source === 'EMPTY' ? <EmptyState /> : <>
        {slide === 'overview' && <Overview snapshot={snapshot} />}
        {slide === 'status' && <StatusBreakdown snapshot={snapshot} />}
        {slide === 'deadlines' && <Deadlines snapshot={snapshot} />}
        {slide === 'departments' && <Departments snapshot={snapshot} />}
        {slide === 'responsibles' && <Responsibles ranking={snapshot.ranking} />}
        {slide === 'podium' && <Podium ranking={snapshot.ranking} weighted={snapshot.methodology === 'WEIGHTED_PRODUCTIVITY_V1'} />}
        {slide === 'ranking' && <Ranking ranking={snapshot.ranking} weighted={snapshot.methodology === 'WEIGHTED_PRODUCTIVITY_V1'} />}
      </>}
    </motion.section></AnimatePresence>
    <footer className="tv-footer"><div className="slide-dots">{slides.map((item, itemIndex) => <span key={item} className={itemIndex === index ? 'active' : ''} />)}</div><span>{paused ? 'Programação pausada · ← → navegar' : 'Rotação automática · ← → navegar · clique para pausar'}</span><time>{new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())}</time></footer>
  </main>;
}

function Brand() { return <div className="tv-brand"><b>ÊXITO</b><span>LEAGUE</span></div>; }
function SectionTitle({ kicker, title }: { kicker: string; title: string }) { return <div className="section-title"><span>{kicker}</span><h1>{title}</h1></div>; }
function EmptyState() { return <div className="tv-empty"><div className="empty-icon">↥</div><SectionTitle kicker="TV CONECTADA" title="Aguardando a primeira publicação" /><p>Importe e publique a planilha no painel administrativo. Os KPIs serão gerados automaticamente.</p></div>; }
function NoWinner({ weighted }: { weighted: boolean }) { return <div className="no-winner"><div className="no-winner-icon">—</div><SectionTitle kicker="RESULTADO DA COMPETÊNCIA" title="Mês sem vencedor" /><p>{weighted ? 'Nenhum colaborador com tarefas ativas nesta competência.' : 'Nenhum participante atendeu aos critérios de pontualidade desta competência.'}</p></div>; }
function Metric({ value, label, tone = 'gold', suffix = '' }: { value: number | string; label: string; tone?: string; suffix?: string }) { return <div className={`tv-metric ${tone}`}><strong>{value}{suffix && <small>{suffix}</small>}</strong><span>{label}</span></div>; }

function Overview({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = snapshot.totals;
  return <div className="overview"><SectionTitle kicker="PAINEL DE PONTUALIDADE" title="Indicadores da competição mensal" /><div className="overview-main overview-main--kpi"><div className="hero-score"><span>PERCENTUAL GERAL NO PRAZO</span><strong>{t.onTimeRate?.toFixed(1) ?? 'N/D'}<small>%</small></strong><div className="hero-progress"><i style={{ width: `${t.onTimeRate ?? 0}%` }} /></div><p>{t.onTimeCompleted} no prazo de {t.completed} concluídas avaliadas</p></div><div className="overview-stats overview-stats--six"><Metric value={t.onTimeCompleted} label="Concluídas no prazo" tone="green" /><Metric value={t.completedLate} label="Concluídas em atraso" tone="red" /><Metric value={t.completedWithFine} label="Com multa" tone="red" /><Metric value={t.openOverdue} label="Abertas fora do prazo" tone="gold" /><Metric value={t.classifiedCount} label="Classificados" tone="green" /><Metric value={t.disqualifiedCount} label="Desclassificados" tone="muted" /></div></div></div>;
}

function StatusBreakdown({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = snapshot.totals;
  const option = { tooltip: { trigger: 'item' }, legend: { bottom: 0, textStyle: { color: '#94a3b8', fontSize: 16 } }, series: [{ type: 'pie', radius: ['55%', '78%'], label: { show: false }, data: [{ value: t.onTimeCompleted, name: 'No prazo', itemStyle: { color: '#4ade80' } }, { value: t.completedLate, name: 'Em atraso', itemStyle: { color: '#fb7185' } }, { value: t.completedWithFine, name: 'Com multa', itemStyle: { color: '#f59e0b' } }] }] };
  return <div><SectionTitle kicker="QUALIDADE DAS ENTREGAS" title="Pontualidade das tarefas concluídas" /><div className="split-kpi"><div className="donut-wrap"><ReactECharts style={{ width: 520, height: 430 }} option={option} /><div className="donut-center"><strong>{t.completed}</strong><span>avaliadas</span></div></div><div className="status-stack"><Metric value={t.onTimeCompleted} label="concluídas no prazo" tone="green" /><Metric value={t.completedLate} label="concluídas em atraso" tone="red" /><Metric value={t.completedWithFine} label="concluídas com multa" tone="gold" /></div></div></div>;
}

function Deadlines({ snapshot }: { snapshot: DashboardSnapshot }) {
  const t = snapshot.totals;
  return <div><SectionTitle kicker="GESTÃO DE PRAZOS" title="Riscos da competência" /><div className="deadline-layout"><div className="overdue-hero"><span>ABERTAS FORA DO PRAZO</span><strong>{t.openOverdue}</strong><p>{t.overdueRate?.toFixed(1) ?? '0,0'}% das tarefas abertas</p><div className="hero-progress red"><i style={{ width: `${Math.min(t.overdueRate ?? 0, 100)}%` }} /></div></div><div className="deadline-grid"><Metric value={t.dueToday} label="Vencem hoje" tone="gold" /><Metric value={t.dueNext7Days} label="Próximos 7 dias" tone="blue" /><Metric value={t.openOnTime} label="Abertas no prazo" tone="green" /><Metric value={t.disqualifiedCount} label="Desclassificados" tone="red" /></div></div></div>;
}

function Departments({ snapshot }: { snapshot: DashboardSnapshot }) {
  return <div><SectionTitle kicker="VISÃO POR DEPARTAMENTO" title="Pontualidade, multas e atrasos" /><div className="department-table"><div className="department-head"><span>#</span><span>DEPARTAMENTO</span><span>RESP.</span><span>AVALIADAS</span><span>NO PRAZO</span><span>MULTAS</span><span>ATRASADAS</span><span>% NO PRAZO</span></div>{snapshot.departments.map((d) => <div className="department-detail" key={d.name}><strong>{d.position}</strong><b>{d.name}</b><span>{d.responsibleCount}</span><span>{d.completed}</span><span className="positive">{d.onTimeCompleted}</span><span className={d.completedWithFine ? 'negative' : 'positive'}>{d.completedWithFine}</span><span className={d.completedLate ? 'negative' : 'positive'}>{d.completedLate}</span><em>{d.onTimeRate?.toFixed(1) ?? 'N/D'}%</em></div>)}</div></div>;
}

function Responsibles({ ranking }: { ranking: RankingEntry[] }) {
  return <div><SectionTitle kicker="PONTUALIDADE POR RESPONSÁVEL" title="Indicadores e situação no mês" /><p className="responsible-note">Dados consolidados de todos os departamentos. Tarefas desconsideradas não entram nestes indicadores.</p><div className="responsible-grid">{ranking.slice(0, 8).map((entry) => <div className="responsible-card" key={entry.employeeId}><div className="portrait small">{initials(entry.displayName)}</div><div className="responsible-name"><b>{entry.displayName}</b><span>{entry.rankingEligibility === 'ELIGIBLE' ? 'CLASSIFICADO' : entry.rankingEligibility === 'PROVISIONAL' ? 'PROVISÓRIO' : 'DESCLASSIFICADO'}</span></div>{responsibleMetrics(entry).map((metric) => <Kpi key={metric.label} value={metric.value} label={metric.label} tone={metric.tone} />)}</div>)}</div></div>;
}
function Kpi({ value, label, tone = '' }: { value: string | number; label: string; tone?: string }) { return <div className={`mini-kpi ${tone}`}><strong>{value}</strong><span>{label}</span></div>; }
function initials(name: string) { return name.split(' ').filter(Boolean).map((part) => part[0]).slice(0, 2).join(''); }

function Podium({ ranking, weighted }: { ranking: RankingEntry[]; weighted: boolean }) {
  const eligible = ranking.filter((entry) => entry.rankingEligibility === 'ELIGIBLE');
  if (eligible.length === 0) return <NoWinner weighted={weighted} />;
  const order = [eligible[1], eligible[0], eligible[2]].filter(Boolean) as RankingEntry[];
  return <div><SectionTitle kicker={weighted ? 'PÓDIO DE PRODUTIVIDADE' : 'PÓDIO DE PONTUALIDADE'} title="Destaques da competência" />{!weighted && eligible.filter((entry) => entry.currentPosition === 1).length > 3 && <p>Há mais primeiros colocados na classificação mensal.</p>}<div className="tv-podium">{order.map((entry) => { const place = entry.currentPosition ?? 1; return <div key={entry.employeeId} className={`podium-person place-${place}`}><div className="portrait">{initials(entry.displayName)}</div><h2>{entry.displayName}</h2><span>{entry.department}</span><strong>{weighted ? entry.productivityRate?.toFixed(2) : entry.onTimeRate?.toFixed(2)}%</strong><small>{weighted ? `${entry.netPoints} pontos líquidos` : `${entry.completedTasks} tarefas avaliadas`}</small><div className="podium-block"><b>{entry.currentPosition}</b><small>{entry.movement === 'UP' ? `▲ ${entry.movementDelta}` : entry.movement === 'DOWN' ? `▼ ${Math.abs(entry.movementDelta ?? 0)}` : entry.movement === 'NEW' ? 'NOVO' : '—'}</small></div></div>; })}</div></div>;
}

function Ranking({ ranking, weighted }: { ranking: RankingEntry[]; weighted: boolean }) {
  const eligible = ranking.filter((entry) => entry.rankingEligibility === 'ELIGIBLE');
  if (eligible.length === 0) return <NoWinner weighted={weighted} />;
  return <div><SectionTitle kicker="CLASSIFICAÇÃO MENSAL" title={weighted ? 'Produtividade por responsável' : 'Percentual de conclusões no prazo'} /><div className="race-table race-table--kpi"><div className="race-head"><span>POS</span><span>RESPONSÁVEL</span><span>DEPTO</span><span>{weighted ? 'GANHOS' : 'CONCLUÍDAS'}</span><span>{weighted ? 'DESCONTOS' : 'NO PRAZO'}</span><span>{weighted ? 'SALDO' : 'OCORRÊNCIAS'}</span><span>{weighted ? 'PRODUTIVIDADE' : '% NO PRAZO'}</span></div>{eligible.slice(0, 9).map((entry) => <div className="race-row" key={entry.employeeId}><strong>{entry.currentPosition}</strong><span>{entry.displayName}</span><span>{entry.department}</span><span>{weighted ? entry.earnedPoints : entry.completedTasks}</span><span>{weighted ? entry.penaltyPoints : entry.onTimeCompletedTasks}</span><span>{weighted ? entry.netPoints : 0}</span><b>{weighted ? entry.productivityRate?.toFixed(2) : entry.onTimeRate?.toFixed(2)}%</b></div>)}</div></div>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><TvApp /></React.StrictMode>);
