declare module '@ant-design/icons' {
  import type { ComponentType, CSSProperties } from 'react';
  type Icon = ComponentType<{ className?: string; style?: CSSProperties; spin?: boolean }>;
  export const ArrowDownOutlined: Icon;
  export const ArrowUpOutlined: Icon;
  export const BarChartOutlined: Icon;
  export const CheckCircleOutlined: Icon;
  export const CrownFilled: Icon;
  export const DashboardOutlined: Icon;
  export const DesktopOutlined: Icon;
  export const DragOutlined: Icon;
  export const FireFilled: Icon;
  export const InboxOutlined: Icon;
  export const LinkOutlined: Icon;
  export const MenuFoldOutlined: Icon;
  export const MenuUnfoldOutlined: Icon;
  export const MinusOutlined: Icon;
  export const PlayCircleOutlined: Icon;
  export const RiseOutlined: Icon;
  export const RocketOutlined: Icon;
  export const StarFilled: Icon;
  export const TeamOutlined: Icon;
  export const TrophyFilled: Icon;
  export const TrophyOutlined: Icon;
  export const UploadOutlined: Icon;
  export const UserOutlined: Icon;
  export const WarningOutlined: Icon;
}

// The pinned Ant Design package is consumed component-by-component so the
// declarations remain available even when npm omits its generated root index.
declare module 'antd' {
  export { default as Alert } from 'antd/es/alert';
  export { default as App } from 'antd/es/app';
  export { default as Avatar } from 'antd/es/avatar';
  export { default as Button } from 'antd/es/button';
  export { default as Card } from 'antd/es/card';
  export { default as Col } from 'antd/es/col';
  export { default as ConfigProvider } from 'antd/es/config-provider';
  export { default as DatePicker } from 'antd/es/date-picker';
  export { default as Descriptions } from 'antd/es/descriptions';
  export { default as Drawer } from 'antd/es/drawer';
  export { default as Empty } from 'antd/es/empty';
  export { default as Form } from 'antd/es/form';
  export { default as Grid } from 'antd/es/grid';
  export { default as Layout } from 'antd/es/layout';
  export { default as List } from 'antd/es/list';
  export { default as Menu } from 'antd/es/menu';
  export { default as InputNumber } from 'antd/es/input-number';
  export { default as Modal } from 'antd/es/modal';
  export { default as Select } from 'antd/es/select';
  export { default as Spin } from 'antd/es/spin';
  export { default as Progress } from 'antd/es/progress';
  export { default as Row } from 'antd/es/row';
  export { default as Segmented } from 'antd/es/segmented';
  export { default as Space } from 'antd/es/space';
  export { default as Statistic } from 'antd/es/statistic';
  export { default as Steps } from 'antd/es/steps';
  export { default as Switch } from 'antd/es/switch';
  export { default as Table } from 'antd/es/table';
  export { default as Tag } from 'antd/es/tag';
  export { default as theme } from 'antd/es/theme';
  export { default as Typography } from 'antd/es/typography';
  export { default as Upload } from 'antd/es/upload';
}

declare module 'antd/locale/pt_BR' {
  import type { Locale } from 'antd/es/locale';
  const locale: Locale;
  export default locale;
}
