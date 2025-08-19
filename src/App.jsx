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

  if (route === 'vpn') {
    return <VPN enterAction={enterAction} />
  }

  // 默认显示VPN功能
  if (route === '') {
    return <VPN enterAction={enterAction} />
  }

  return false
}
