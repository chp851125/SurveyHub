import { Alert, Descriptions, Table, Tag, Typography } from 'antd'
import { useMemo } from 'react'
import { countUserData } from '../data/userData'
import { getRuntime } from '../data/runtime'
import { validateSeedData } from '../data/seed/validate'
import { STORAGE_PREFIX } from '../data/storageKeys'
import { formatDisplay } from '../utils/date'

/** 只在開發模式提供（見 router）：示範資料驗證結果與目前 surveyhub: key 數量。 */
export default function DevCheckPage() {
  const { results, runtime, keys } = useMemo(() => {
    const rt = getRuntime()
    const checks = validateSeedData(rt.demo, {
      writeCount: () => rt.storage.writeCount,
      writesDuringLoad: rt.writesDuringLoad,
    })
    return {
      runtime: rt,
      results: checks,
      keys: rt.storage.keys().filter((k) => k.startsWith(STORAGE_PREFIX)),
    }
  }, [])

  const failed = results.filter((r) => !r.passed).length
  const { demo } = runtime

  return (
    <div>
      <Typography.Title level={3}>示範資料檢查（Development）</Typography.Title>
      <Alert
        style={{ marginBottom: 16 }}
        type={failed === 0 ? 'success' : 'error'}
        showIcon
        title={failed === 0 ? `全部 ${results.length} 項通過` : `${failed} 項未通過（共 ${results.length} 項）`}
      />
      <Descriptions bordered size="small" column={2} style={{ marginBottom: 16 }}>
        <Descriptions.Item label="種子">{demo.meta.seed}</Descriptions.Item>
        <Descriptions.Item label="基準日">{formatDisplay(demo.meta.baseDate)}</Descriptions.Item>
        <Descriptions.Item label="目前 surveyhub: key 數量">{countUserData(runtime.storage)}</Descriptions.Item>
        <Descriptions.Item label="載入期間寫入次數">{runtime.writesDuringLoad}</Descriptions.Item>
        <Descriptions.Item label="問卷（含範本）">{demo.surveys.length}</Descriptions.Item>
        <Descriptions.Item label="回覆">{demo.responses.length}</Descriptions.Item>
        <Descriptions.Item label="使用者 / 部門">
          {demo.users.length} / {demo.departments.length}
        </Descriptions.Item>
        <Descriptions.Item label="稽核紀錄">{demo.auditLogs.length}</Descriptions.Item>
        <Descriptions.Item label="現有 key" span={2}>
          {keys.length === 0 ? '（無）' : keys.join('、')}
        </Descriptions.Item>
      </Descriptions>
      <Table
        size="small"
        pagination={false}
        rowKey="name"
        dataSource={results}
        columns={[
          {
            title: '結果',
            dataIndex: 'passed',
            width: 80,
            render: (passed: boolean) => (passed ? <Tag color="success">通過</Tag> : <Tag color="error">未通過</Tag>),
          },
          { title: '項目', dataIndex: 'name', width: 380 },
          { title: '說明', dataIndex: 'detail' },
        ]}
      />
    </div>
  )
}
