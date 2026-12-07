import { Typography } from 'antd'

interface PlaceholderPageProps {
  title: string
}

export default function PlaceholderPage({ title }: PlaceholderPageProps) {
  return <Typography.Title level={3}>{title}</Typography.Title>
}
