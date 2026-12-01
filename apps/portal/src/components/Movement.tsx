import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined, StarFilled } from '@ant-design/icons';
import type { RankingEntry } from '@exito/shared';
export function Movement({ entry }: { entry: RankingEntry }) {
  if (entry.movement === 'NEW') return <span className="movement movement--new"><StarFilled /> Novo</span>;
  if (entry.movement === 'UP') return <span className="movement movement--up"><ArrowUpOutlined /> {entry.movementDelta}</span>;
  if (entry.movement === 'DOWN') return <span className="movement movement--down"><ArrowDownOutlined /> {Math.abs(entry.movementDelta ?? 0)}</span>;
  return <span className="movement"><MinusOutlined /> 0</span>;
}

