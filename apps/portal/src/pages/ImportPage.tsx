import { useEffect, useState } from 'react';
import { CheckCircleOutlined, InboxOutlined, WarningOutlined } from '@ant-design/icons';
import { Alert, App, Button, Card, Col, DatePicker, Descriptions, Form, Modal, Row, Select, Space, Steps, Table, Tag, Typography, Upload } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import type { DashboardSnapshot, ImportPreview } from '@exito/shared';

interface PreviewResponse extends Omit<ImportPreview, 'rows'> {
  importId: string;
  fileHash: string;
  sheetName: string;
  periodStart: string;
  periodEnd: string;
  projectedTotals: DashboardSnapshot['totals'];
  projectedRanking: DashboardSnapshot['ranking'];
  methodology: DashboardSnapshot['methodology'];
  dataThrough: string;
  newTypes: string[];
  ruleVersion: number;
}

export function ImportPage() {
  const { message } = App.useApp();
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [published, setPublished] = useState(false);
  const [form] = Form.useForm();
  const [cutoffForm] = Form.useForm();
  const [showCutoff, setShowCutoff] = useState(false);
  const [cutoff, setCutoff] = useState<string | null>();
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/imports/cutoff', { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      setCutoff((await response.json()).data);
    }).catch(() => { if (!controller.signal.aborted) setCutoff(undefined); });
    return () => controller.abort();
  }, [published]);

  async function analyze() {
    const values = form.getFieldsValue();
    const coverage = cutoffForm.getFieldsValue();
    if (loading) return;
    if (!file) return message.error('Selecione uma planilha .xlsx.');
    setLoading(true);
    try {
      const data = new FormData();
      data.append('periodStart', values.period[0].format('YYYY-MM-DD'));
      data.append('periodEnd', values.period[1].format('YYYY-MM-DD'));
      data.append('dataThrough', coverage.dataThrough.format('YYYY-MM-DD'));
      data.append('mode', coverage.mode);
      data.append('file', file);
      const response = await fetch('/api/v1/imports/preview', { method: 'POST', body: data, credentials: 'include' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Falha ao analisar a planilha.');
      setPreview(body.data); setPublished(false); setShowCutoff(false); cutoffForm.resetFields(); message.success('Planilha analisada. Confira a prévia.');
    } catch (error) { message.error(error instanceof Error ? error.message : 'Falha ao analisar.'); }
    finally { setLoading(false); }
  }

  async function publish() {
    if (!preview) return;
    setPublishing(true);
    try {
      const response = await fetch(`/api/v1/imports/${preview.importId}/publish`, { method: 'POST', credentials: 'include' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message ?? 'Falha ao publicar.');
      setPublished(true); message.success('Competência publicada e ranking atualizado.');
    } catch (error) { message.error(error instanceof Error ? error.message : 'Falha ao publicar.'); }
    finally { setPublishing(false); }
  }

  const current = published ? 3 : preview ? 2 : file ? 1 : 0;
  return <div className="page-stack">
    <div className="page-heading"><div><Typography.Title level={2}>Importação mensal</Typography.Title><Typography.Text type="secondary">Selecione o início e o fim do período que será considerado no ranking.</Typography.Text></div></div>
    <Steps current={current} items={[{ title: 'Arquivo' }, { title: 'Mapeamento' }, { title: 'Validação' }, { title: 'Publicação' }]} />
    {!preview && <Card title="1. Selecione a fonte">
      <Form layout="vertical" form={form} initialValues={{ period: [dayjs().startOf('month'), dayjs().endOf('month')] }}>
        <Row gutter={16}><Col xs={24} md={16}><Form.Item label="Período da competição" name="period" rules={[{ required: true, message: 'Informe a data inicial e a data final.' }]}><DatePicker.RangePicker format="DD/MM/YYYY" className="full-width" allowClear={false} /></Form.Item></Col></Row>
        <Form.Item label="Planilha padrão (.xlsx)" required>
          <Upload.Dragger accept=".xlsx" maxCount={1} beforeUpload={(next: File) => { setFile(next); return false; }} onRemove={() => { setFile(null); setPreview(null); }} fileList={file ? [file as any] : []}>
            <p className="ant-upload-drag-icon"><InboxOutlined /></p><p className="ant-upload-text">Arraste o arquivo ou clique para selecionar</p><p className="ant-upload-hint">O arquivo será validado antes de qualquer publicação.</p>
          </Upload.Dragger>
        </Form.Item>
        <Alert showIcon type="info" message="Como a importação mensal funciona" description="Somente tarefas com vencimento dentro do período selecionado entram no ranking. Tarefas conhecidas são atualizadas quando reaparecem; a ausência não significa exclusão." />
        <Button type="primary" onClick={() => { void form.validateFields().then(() => setShowCutoff(true)).catch(() => {}); }} disabled={!file} className="top-gap">Analisar planilha</Button>
      </Form>
    </Card>}
    <Modal title="Dados da importação" open={showCutoff} confirmLoading={loading} okText="Gerar prévia" cancelText="Cancelar"
      onOk={() => cutoffForm.submit()} onCancel={() => { if (!loading) setShowCutoff(false); }}>
      <Typography.Paragraph>Último corte publicado: {cutoff ? dayjs(cutoff).format('DD/MM/YYYY') : cutoff === null ? 'Primeira importação por corte' : 'Indisponível'}</Typography.Paragraph>
      <Form form={cutoffForm} layout="vertical" initialValues={{ mode: 'normal' }} onFinish={analyze}>
        <Form.Item label="Dados atualizados até" name="dataThrough" rules={[{ required: true, message: 'Informe a data de corte do relatório.' }]}>
          <DatePicker className="full-width" format="DD/MM/YYYY" disabledDate={(date: Dayjs) => date.isAfter(dayjs(), 'day')} />
        </Form.Item>
        <Form.Item label="Modo de importação" name="mode">
          <Select options={[{ value: 'normal', label: 'Importação normal' }, { value: 'reprocess', label: 'Reprocessar competência' }]} />
        </Form.Item>
      </Form>
    </Modal>
    {preview && <>
      <Alert showIcon type={preview.canPublish ? 'success' : 'warning'} icon={preview.canPublish ? <CheckCircleOutlined /> : <WarningOutlined />} message={preview.canPublish ? 'Arquivo pronto para publicação' : 'Existem pendências que bloqueiam a publicação'} description={`${preview.uniqueRows} registros únicos de ${preview.totalRows} linhas lidas.`} />
      <Row gutter={[16, 16]}><Summary title="Novas" value={preview.newRows} /><Summary title="Atualizadas" value={preview.updatedRows} /><Summary title="Duplicadas" value={preview.exactDuplicateRows} /><Summary title="Ambíguas" value={preview.ambiguousRows} /></Row>
      <Card title="Dados lidos do arquivo">
        <Typography.Paragraph type="secondary">Contagem das marcações presentes no arquivo, inclusive em tarefas desconsideradas. Serve para conferir a extração.</Typography.Paragraph>
        <Row gutter={[16, 16]}><Summary title="Marcadas no prazo" value={preview.rawPerformance.onTime} /><Summary title="Marcadas com multa" value={preview.rawPerformance.withFine} /><Summary title="Marcadas em atraso" value={preview.rawPerformance.completedLate} /><Summary title="Inconsistentes" value={preview.invalidPerformanceRows} /></Row>
      </Card>
      <Card title="Dados considerados no painel">
        <Typography.Paragraph type="secondary">Projeção após aplicar o período, a deduplicação e a exclusão de tarefas desconsideradas. Estes números serão usados no painel ao publicar.</Typography.Paragraph>
        <Row gutter={[16, 16]}><Summary title="Concluídas no prazo" value={preview.projectedTotals.onTimeCompleted} /><Summary title="Concluídas com multa" value={preview.projectedTotals.completedWithFine} /><Summary title="Concluídas em atraso" value={preview.projectedTotals.completedLate} /><Summary title="Abertas fora do prazo" value={preview.projectedTotals.openOverdue} /></Row>
        <Typography.Text type="secondary">Desconsideradas excluídas dos indicadores: {preview.projectedTotals.disregarded}</Typography.Text>
      </Card>
      <Card title="Resultado da validação"><Descriptions bordered column={{ xs: 1, md: 2 }} items={[
        { key: 'mode', label: 'Modo', children: <Tag color="blue">Incremental mensal</Tag> },
        { key: 'period', label: 'Período do ranking', children: `${dayjs(preview.periodStart).format('DD/MM/YYYY')} a ${dayjs(preview.periodEnd).format('DD/MM/YYYY')}` },
        { key: 'sheet', label: 'Aba', children: preview.sheetName },
        { key: 'statuses', label: 'Status', children: `Concluídas ${preview.statuses.COMPLETED} · Abertas ${preview.statuses.OPEN} · Desconsideradas ${preview.statuses.DISREGARDED}` },
        { key: 'methodology', label: 'Metodologia', children: <Tag color="gold">{preview.methodology === 'INDIVIDUAL_ON_TIME_V1' ? 'Pontualidade individual' : 'Produtividade ponderada'} · regra {preview.ruleVersion}</Tag> },
        { key: 'cutoff', label: 'Dados atualizados até', children: dayjs(preview.dataThrough).format('DD/MM/YYYY') },
        { key: 'hash', label: 'Hash', children: <Typography.Text code ellipsis>{preview.fileHash}</Typography.Text> },
      ]} /></Card>
      <Card title="Classificação e produtividade projetadas">
        {preview.newTypes.length > 0 && <Alert showIcon type="info" message="Novos tipos com peso padrão 1" description={preview.newTypes.join(', ')} />}
        <Table rowKey="employeeId" scroll={{ x: 980 }} dataSource={preview.projectedRanking} pagination={{ pageSize: 8 }} columns={[
          { title: 'Posição', dataIndex: 'currentPosition', render: (value: number | null) => value ?? '—' },
          { title: 'Colaborador', dataIndex: 'displayName' },
          { title: 'Situação', dataIndex: 'rankingEligibility', render: (value: string) => ({ ELIGIBLE: 'Classificado', PROVISIONAL: 'Provisório', DISQUALIFIED: 'Desclassificado' }[value] ?? '—') },
          { title: 'Conclusões no prazo', dataIndex: 'onTimeRate', render: (value: number | null) => value == null ? 'N/D' : `${value.toFixed(2)}%` },
          ...(preview.methodology === 'INDIVIDUAL_ON_TIME_V1' ? [{ title: 'Pontos oficiais', dataIndex: 'officialPoints', render: (value?: number | null) => value ?? '—' }] : []),
          { title: 'Ganhos', dataIndex: 'earnedPoints' },
          { title: 'Descontos', dataIndex: 'penaltyPoints' }, { title: 'Saldo', dataIndex: 'netPoints' },
          { title: 'Produtividade', dataIndex: 'productivityRate', render: (value?: number) => value == null ? 'N/D' : `${value.toFixed(2)}%` },
        ]} />
      </Card>
      {preview.issues.length > 0 && <Card title="Pendências"><Table rowKey={(r: PreviewResponse['issues'][number]) => `${r.rowNumber}-${r.code}`} dataSource={preview.issues} pagination={{ pageSize: 8 }} columns={[{ title: 'Linha', dataIndex: 'rowNumber', width: 90 }, { title: 'Tipo', dataIndex: 'code', render: (value: string) => <Tag color="warning">{value}</Tag> }, { title: 'Como corrigir', dataIndex: 'message' }]} /></Card>}
      <Space><Button onClick={() => setPreview(null)}>Trocar arquivo ou período</Button><Button type="primary" disabled={!preview.canPublish || published} loading={publishing} onClick={publish}>{published ? 'Competência publicada' : 'Publicar competência e atualizar ranking'}</Button></Space>
    </>}
  </div>;
}

function Summary({ title, value }: { title: string; value: number }) { return <Col xs={12} md={6}><Card><Typography.Text type="secondary">{title}</Typography.Text><Typography.Title level={2}>{value}</Typography.Title></Card></Col>; }

