import { Button, Card, Col, List, Row, Space, Switch, Tag, Typography } from 'antd';
import { DesktopOutlined, DragOutlined, LinkOutlined, PlayCircleOutlined } from '@ant-design/icons';

const screens = ['KPIs de pontualidade', 'Qualidade das entregas', 'Riscos da competência', 'Pontualidade por departamento', 'Situação por responsável', 'Pódio mensal', 'Classificação mensal'];
export function TvStudioPage() {
  return <div className="page-stack"><div className="page-heading"><div><Typography.Title level={2}>TV Studio</Typography.Title><Typography.Text type="secondary">Controle a programação sem interagir fisicamente com as televisões.</Typography.Text></div><Button type="primary" icon={<LinkOutlined />}>Parear dispositivo</Button></div>
    <Row gutter={[16, 16]}><Col xs={24} xl={15}><Card title="Playlist principal" extra={<Tag color="green">Ativa</Tag>}><List dataSource={screens} renderItem={(item: string, index: number) => <List.Item actions={[<Switch key="status" defaultChecked aria-label={`Exibir ${item}`} />]}><Space><DragOutlined className="drag-handle" /><span className="playlist-index">{String(index + 1).padStart(2,'0')}</span><strong>{item}</strong><Typography.Text type="secondary">{index === 0 ? '8 s' : '12 s'}</Typography.Text></Space></List.Item>} /></Card></Col><Col xs={24} xl={9}><Card title="Dispositivo"><div className="device-card"><DesktopOutlined /><Typography.Title level={3}>TV Recepção</Typography.Title><Tag color="green">Online agora</Tag><Typography.Text type="secondary">Última atualização há 12 segundos</Typography.Text><Button icon={<PlayCircleOutlined />}>Abrir prévia</Button></div></Card><Card title="Programação" className="top-gap"><Typography.Text>Segunda a sexta</Typography.Text><Typography.Title level={4}>08:00 — 18:30</Typography.Title><Typography.Text type="secondary">Fora do horário, a TV exibe a tela institucional.</Typography.Text></Card></Col></Row>
  </div>;
}

