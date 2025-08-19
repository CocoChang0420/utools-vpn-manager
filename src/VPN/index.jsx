import React, { useState, useEffect } from 'react'
import './index.css'

export default function VPN ({ enterAction }) {
  const [vpnList, setVpnList] = useState([])
  const [loading, setLoading] = useState(true)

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
    // 初始获取VPN列表
    getVPNs()

    // 注册更新VPN列表的快捷键
    const updateHotkey = utools.registerHotkey('command+u', () => {
      getVPNs()
    })

    return () => {
      // 解绑快捷键
      updateHotkey()
    }
  }, [])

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
        <h2>VPN连接管理</h2>
        <button onClick={getVPNs} className="refresh-btn">刷新</button>
      </div>
      {vpnList.length === 0 ? (
        <div className="no-vpn">未找到VPN配置</div>
      ) : (
        <ul className="vpn-list">
          {vpnList.map((vpn) => (
            <li key={vpn.name} className="vpn-item">
              <div className="vpn-name">{vpn.name}</div>
              <div className={`vpn-status ${vpn.connected ? 'connected' : 'disconnected'}`}>
                {vpn.connected ? '已连接' : '未连接'}
              </div>
              <button
                onClick={() => (vpn.connected ? disconnectVPN(vpn.name) : connectVPN(vpn.name))}
                className={vpn.connected ? 'disconnect-btn' : 'connect-btn'}
              >
                {vpn.connected ? '断开' : '连接'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}