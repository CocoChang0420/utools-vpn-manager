const { execSync } = require('node:child_process')

// VPN 服務
const vpnService = {
  getVPNs() {
    try {
      const output = execSync('scutil --nc list').toString()
      const vpnList = []
      const lines = output.split('\n')

      lines.forEach(line => {
        if (line.match(/(VPN|IPSec|L2TP|PPTP|IKEv2)/i)) {
          const nameMatch = line.match(/"([^"]+)"/)
          const statusMatch = line.match(/(Connected|Disconnected)/)
          const typeMatch = line.match(/\(([^)]+)\)/)
          
          if (nameMatch) {
            const vpn = {
              name: nameMatch[1],
              connected: statusMatch ? statusMatch[1] === 'Connected' : false,
              type: typeMatch ? typeMatch[1] : 'VPN'
            }
            
            if (!vpnList.find(v => v.name === vpn.name)) {
              vpnList.push(vpn)
            }
          }
        }
      })

      return vpnList
    } catch (error) {
      console.error('獲取 VPN 列表失敗:', error)
      return []
    }
  },

  toggleVPN(name, isConnected) {
    try {
      const command = isConnected 
        ? `scutil --nc stop "${name}"`
        : `scutil --nc start "${name}"`
      
      execSync(command, { timeout: 10000 })
      return true
    } catch (error) {
      console.error(`VPN 操作失敗:`, error.message)
      return false
    }
  }
}

// uTools 模板插件 list mode 配置
window.exports = {
  "vpn": {
    mode: "list",
    args: {
      // 進入插件時的初始化
      enter: (action, callbackSetList) => {
        console.log('VPN 插件啟動')
        
        try {
          const allVPNs = vpnService.getVPNs()
          console.log('找到 VPN:', allVPNs.length, '個')
          
          if (allVPNs.length === 0) {
            callbackSetList([{
              title: "未找到 VPN 配置",
              description: "請先在系統設置中配置 VPN"
            }])
            return
          }
          
          const listItems = allVPNs.map(vpn => {
            const statusText = vpn.connected ? '✅ 已連接' : '⭕ 未連接'
            const actionText = vpn.connected ? '點擊斷開' : '點擊連接'
            
            return {
              title: vpn.name,
              description: `${vpn.type} - ${statusText} - ${actionText}`,
              vpnData: vpn
            }
          })
          
          console.log('設置列表項目:', listItems.length, '個')
          callbackSetList(listItems)
        } catch (error) {
          console.error('初始化錯誤:', error)
          callbackSetList([{
            title: "插件錯誤",
            description: `錯誤: ${error.message}`
          }])
        }
      },
      
      // 搜尋功能
      search: (action, searchWord, callbackSetList) => {
        try {
          const allVPNs = vpnService.getVPNs()
          
          if (allVPNs.length === 0) {
            callbackSetList([{
              title: "未找到 VPN 配置",
              description: "請先在系統設置中配置 VPN"
            }])
            return
          }
          
          const filteredVPNs = allVPNs.filter(vpn => {
            const search = searchWord.toLowerCase()
            return vpn.name.toLowerCase().includes(search) || 
                   vpn.type.toLowerCase().includes(search)
          })
          
          const listItems = filteredVPNs.map(vpn => {
            const statusText = vpn.connected ? '✅ 已連接' : '⭕ 未連接'
            const actionText = vpn.connected ? '點擊斷開' : '點擊連接'
            
            return {
              title: vpn.name,
              description: `${vpn.type} - ${statusText} - ${actionText}`,
              vpnData: vpn
            }
          })
          
          callbackSetList(listItems)
        } catch (error) {
          console.error('搜尋錯誤:', error)
        }
      },
      
      // 選擇項目時的處理
      select: (action, itemData, callbackSetList) => {
        try {
          console.log('選擇項目:', itemData)
          
          if (itemData.vpnData) {
            const vpn = itemData.vpnData
            const success = vpnService.toggleVPN(vpn.name, vpn.connected)
            
            const message = vpn.connected 
              ? (success ? `已斷開 VPN: ${vpn.name}` : `斷開失敗: ${vpn.name}`)
              : (success ? `正在連接 VPN: ${vpn.name}` : `連接失敗: ${vpn.name}`)
            
            utools.showNotification(message)
            
            if (success) {
              setTimeout(() => {
                utools.hideMainWindow()
              }, 1500)
            }
          }
        } catch (error) {
          console.error('選擇錯誤:', error)
        }
      },
      
      // 搜尋框占位符
      placeholder: "搜尋 VPN..."
    }
  }
}