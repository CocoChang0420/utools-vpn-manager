import React, { useState, useEffect } from 'react'
import './index.css'

export default function VPN ({ enterAction }) {
  const [vpnList, setVpnList] = useState([])
  const [loading, setLoading] = useState(true)
  const [networkInfo, setNetworkInfo] = useState(null)
  const [mode, setMode] = useState('list') // list, status

  // 获取VPN列表
  const getVPNs = async () => {
    setLoading(true)
    try {
      const list = window.services.getVPNs()
      setVpnList(list)
    } catch (error) {
      console.error('获取VPN列表失败:', error)
    }
    setLoading(false)
  }

  // 獲取網路狀態資訊
  const getNetworkStatus = async () => {
    setLoading(true)
    try {
      const info = window.services.getNetworkInfo()
      setNetworkInfo(info)
    } catch (error) {
      console.error('获取网络状态失败:', error)
    }
    setLoading(false)
  }

  // 连接VPN
  const connectVPN = (name) => {
    try {
      const result = window.services.connectVPN(name)
      if (result) {
        // 更新状态
        getVPNs()
        utools.showNotification('VPN连接成功')
      } else {
        utools.showNotification('VPN连接失败')
      }
    } catch (error) {
      console.error('连接VPN失败:', error)
      utools.showNotification('VPN连接失败')
    }
  }

  // 断开VPN
  const disconnectVPN = (name) => {
    try {
      const result = window.services.disconnectVPN(name)
      if (result) {
        // 更新状态
        getVPNs()
        utools.showNotification('VPN已断开')
      } else {
        utools.showNotification('VPN断开失败')
      }
    } catch (error) {
      console.error('断开VPN失败:', error)
      utools.showNotification('VPN断开失败')
    }
  }

  useEffect(() => {
    // 根據進入模式決定初始操作
    if (enterAction.code === 'vpn_status') {
      setMode('status')
      getNetworkStatus()
    } else if (enterAction.code === 'vpn_quick') {
      // 處理快速連接命令
      handleQuickAction()
    } else {
      setMode('list')
      getVPNs()
    }

    // 添加鍵盤事件監聽
    const handleKeyPress = (event) => {
      if (event.metaKey && event.key === 'r') {
        event.preventDefault()
        if (mode === 'status') {
          getNetworkStatus()
        } else {
          getVPNs()
        }
      }
    }

    document.addEventListener('keydown', handleKeyPress)

    return () => {
      document.removeEventListener('keydown', handleKeyPress)
    }
  }, [enterAction, mode])

  // 處理快速操作命令
  const handleQuickAction = () => {
    if (enterAction.payload) {
      const match = enterAction.payload.match(/(connect|連接|启动)\s+(.+)/i)
      if (match) {
        const vpnName = match[2].trim()
        connectVPN(vpnName)
      }
    }
    getVPNs()
  }

  if (loading) {
    return (
      <div className="vpn-container">
        <div className="vpn-loading">加载中...</div>
      </div>
    )
  }

  return (
    <div className="vpn-container">
      <div className="vpn-header">
        <h2>{mode === 'status' ? '網路狀態' : 'VPN 連接管理'}</h2>
        <div className="header-actions">
          {mode === 'list' && (
            <button onClick={() => { setMode('status'); getNetworkStatus(); }} className="mode-btn">
              網路狀態
            </button>
          )}
          {mode === 'status' && (
            <button onClick={() => { setMode('list'); getVPNs(); }} className="mode-btn">
              VPN 管理
            </button>
          )}
          <button 
            onClick={mode === 'status' ? getNetworkStatus : getVPNs} 
            className="refresh-btn"
            title="快捷鍵: Cmd+R"
          >
            刷新
          </button>
        </div>
      </div>
      
      {mode === 'list' ? (
        vpnList.length === 0 ? (
          <div className="no-vpn">未找到 VPN 配置</div>
        ) : (
          <ul className="vpn-list">
            {vpnList.map((vpn) => (
              <li key={vpn.name} className="vpn-item">
                <div className="vpn-info">
                  <div className="vpn-name">{vpn.name}</div>
                  <div className="vpn-type">{vpn.type}</div>
                </div>
                <div className={`vpn-status ${vpn.connected ? 'connected' : 'disconnected'}`}>
                  {vpn.connected ? '已連接' : '未連接'}
                </div>
                <button
                  onClick={() => (vpn.connected ? disconnectVPN(vpn.name) : connectVPN(vpn.name))}
                  className={vpn.connected ? 'disconnect-btn' : 'connect-btn'}
                >
                  {vpn.connected ? '斷開' : '連接'}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="network-status">
          {networkInfo && (
            <>
              <div className="status-section">
                <h3>網路介面</h3>
                <pre className="network-info-text">{networkInfo.interfaces}</pre>
              </div>
              <div className="status-section">
                <h3>路由表</h3>
                <pre className="network-info-text">{networkInfo.routes}</pre>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}