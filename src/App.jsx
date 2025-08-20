import { useEffect, useState } from 'react'
import VPN from './VPN'

export default function App () {
  const [enterAction, setEnterAction] = useState({})
  const [route, setRoute] = useState('')

  useEffect(() => {
    window.utools.onPluginEnter((action) => {
      setRoute(action.code)
      setEnterAction(action)
    })
    window.utools.onPluginOut((isKill) => {
      setRoute('')
    })
  }, [])

  // 根據不同的路由顯示不同功能
  switch (route) {
    case 'vpn':
    case 'vpn_quick':
    case 'vpn_status':
      return <VPN enterAction={enterAction} />
    case '':
    default:
      return <VPN enterAction={enterAction} />
  }
}
