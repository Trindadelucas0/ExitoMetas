import { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, InputNumber, Space, Spin, Switch, Typography } from 'antd';
import type { PointRules } from '@exito/shared';

const penaltyFields = [
  ['fine', 'Multa'],
  ['late', 'Conclusão atrasada'],
  ['openOverdue', 'Tarefa aberta vencida'],
] as const;

export function PointRulesPage() {
  const [state, setState] = useState<{ rules: PointRules; canEdit: boolean }>();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/v1/point-rules', { signal: controller.signal }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message);
      setState(body.data);
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err.message || 'Falha ao carregar as regras.'); });
    return () => controller.abort();
  }, [attempt]);

  async function save(values: Pick<PointRules, 'penalties' | 'types'>) {
    if (!state?.canEdit || saving) return;
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const response = await fetch('/api/v1/point-rules', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ penalties: values.penalties, version: state.rules.version,
          types: state.rules.types.map((type, index) => ({ ...values.types[index], code: type.code })) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error?.message);
      setState({ ...state, rules: body.data });
      setSaved(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Falha ao salvar as regras.'); }
    finally { setSaving(false); }
  }

  return <div className="page-stack">
    <Typography.Title level={2}>Regras de pontuação</Typography.Title>
    {error && <Alert type="error" showIcon message={error} action={<Button onClick={() => { setError(''); setAttempt(attempt + 1); }}>Recarregar</Button>} />}
    {saved && <Alert type="success" showIcon message="Nova versão da regra salva." />}
    {!state && !error && <Spin aria-label="Carregando regras" />}
    {state && <Form key={`${attempt}:${state.rules.version}`} layout="vertical" disabled={!state.canEdit || saving}
      initialValues={{ penalties: state.rules.penalties ?? {}, types: state.rules.types }} onFinish={save}>
      <Space direction="vertical" size="middle" className="full-width">
        <Card title="Descontos em pontos por ocorrência">
          <Typography.Paragraph>Informe os três valores. Use zero para um desconto que não se aplica.</Typography.Paragraph>
          <Space wrap align="start">{penaltyFields.map(([key, label]) => <Form.Item key={key} label={label} name={['penalties', key]} rules={[{ required: true, message: 'Informe o desconto.' }]}>
            <InputNumber min={0} max={1000000} precision={2} />
          </Form.Item>)}</Space>
        </Card>
        <Card title="Tipos de tarefa" extra={<span>Peso padrão: 1</span>}>
          {state.rules.types.map((type, index) => <div key={type.code}>
            <Typography.Paragraph><strong>{type.code}</strong> {type.name}</Typography.Paragraph>
            <Space wrap align="start">
              <Form.Item label="Peso" name={['types', index, 'weight']} rules={[{ required: true, type: 'number', min: 0.01, message: 'Informe um peso positivo.' }]}>
                <InputNumber min={0.01} max={1000000} precision={2} />
              </Form.Item>
              <Form.Item label="Ativo" name={['types', index, 'active']} valuePropName="checked"><Switch /></Form.Item>
            </Space>
          </div>)}
        </Card>
        {state.canEdit && <Button htmlType="submit" type="primary" loading={saving}>Salvar nova versão da regra</Button>}
      </Space>
    </Form>}
  </div>;
}
