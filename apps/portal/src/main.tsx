import React from 'react';
import ReactDOM from 'react-dom/client';
import { App as AntApp, ConfigProvider, theme } from 'antd';
import ptBR from 'antd/locale/pt_BR';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ConfigProvider locale={ptBR} theme={{
      algorithm: theme.darkAlgorithm,
      token: { colorPrimary: '#fbbf24', colorSuccess: '#4ade80', colorInfo: '#60a5fa', colorError: '#f87171', colorBgBase: '#0b1018', colorBgContainer: '#151d29', colorBorder: '#253043', colorText: '#f8fafc', colorTextSecondary: '#94a3b8', borderRadius: 10, fontFamily: 'Inter, system-ui, sans-serif' },
      components: { Layout: { bodyBg: '#0b1018', siderBg: '#101722', headerBg: '#0b1018' }, Menu: { darkItemBg: '#101722', darkItemSelectedBg: '#2c2514', darkItemSelectedColor: '#fbbf24' }, Card: { headerBg: 'transparent' }, Table: { headerBg: '#101722' } },
    }}>
      <AntApp><BrowserRouter><App /></BrowserRouter></AntApp>
    </ConfigProvider>
  </React.StrictMode>,
);

