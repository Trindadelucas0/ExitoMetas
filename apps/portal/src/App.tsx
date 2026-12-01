import { useState } from 'react';
import { BarChartOutlined, DashboardOutlined, DesktopOutlined, MenuFoldOutlined, MenuUnfoldOutlined, RocketOutlined, TeamOutlined, TrophyOutlined, UploadOutlined } from '@ant-design/icons';
import { Button, Drawer, Grid, Layout, Menu, Space, Tag, Typography } from 'antd';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminDashboard } from './pages/AdminDashboard';
import { ImportPage } from './pages/ImportPage';
import { RankingPage } from './pages/RankingPage';
import { TvStudioPage } from './pages/TvStudioPage';
import { PointRulesPage } from './pages/PointRulesPage';

const { Header, Sider, Content } = Layout;
const items = [
  { key: '/admin', icon: <DashboardOutlined />, label: <Link to="/admin">Visão geral</Link> },
  { key: '/admin/importacoes', icon: <UploadOutlined />, label: <Link to="/admin/importacoes">Importações</Link> },
  { key: '/admin/rankings', icon: <TrophyOutlined />, label: <Link to="/admin/rankings">Rankings</Link> },
  { key: '/admin/equipe', icon: <TeamOutlined />, label: 'Equipe', disabled: true },
  { key: '/admin/metas', icon: <RocketOutlined />, label: 'Metas', disabled: true },
  { key: '/admin/regras', icon: <RocketOutlined />, label: <Link to="/admin/regras">Regras de pontuação</Link> },
  { key: '/admin/tv-studio', icon: <DesktopOutlined />, label: <Link to="/admin/tv-studio">TV Studio</Link> },
];

export function App() {
  const screens = Grid.useBreakpoint();
  const mobile = !screens.lg;
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigation = <Menu theme="dark" mode="inline" selectedKeys={[location.pathname]} items={items} onClick={() => setMenuOpen(false)} />;
  return (
    <Layout className="app-shell">
      {!mobile && <Sider width={248} className="app-sider"><Brand />{navigation}</Sider>}
      <Layout>
        <Header className="app-header">
          <Space>
            {mobile && <Button type="text" aria-label="Abrir menu" icon={menuOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />} onClick={() => setMenuOpen(true)} />}
            {mobile && <Brand compact />}
          </Space>
          <Space><Tag color="gold">Administrador</Tag><Typography.Text type="secondary" className="header-date">Gestão da Êxito League</Typography.Text></Space>
        </Header>
        <Content className="app-content">
          <Routes>
            <Route path="/" element={<Navigate to="/admin" replace />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/importacoes" element={<ImportPage />} />
            <Route path="/admin/rankings" element={<RankingPage />} />
            <Route path="/admin/regras" element={<PointRulesPage />} />
            <Route path="/admin/tv-studio" element={<TvStudioPage />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </Content>
      </Layout>
      <Drawer title="Êxito League" placement="left" open={menuOpen} onClose={() => setMenuOpen(false)} styles={{ body: { padding: 0, background: '#101722' } }}>{navigation}</Drawer>
    </Layout>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return <div className={`brand ${compact ? 'brand--compact' : ''}`}><span className="brand-mark"><BarChartOutlined /></span>{!compact && <span><strong>ÊXITO</strong><small>LEAGUE</small></span>}</div>;
}

