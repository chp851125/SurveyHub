import { ConfigProvider } from 'antd'
import zhTW from 'antd/locale/zh_TW'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-tw'
import AppRouter from './router'

dayjs.locale('zh-tw')

export default function App() {
  return (
    <ConfigProvider locale={zhTW}>
      <AppRouter />
    </ConfigProvider>
  )
}
