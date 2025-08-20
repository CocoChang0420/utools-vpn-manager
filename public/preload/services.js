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
      
      // 根據錯誤類型提供更具體的通知
      let message = `VPN 操作失敗: ${name}`
      
      if (error.code === 'TIMEOUT') {
        message = `VPN 操作超時: ${name} (10秒內未完成)`
      } else if (error.message.includes('timeout')) {
        message = `VPN 操作超時: ${name} (請檢查網路連接)`
      } else if (error.message.includes('No such file')) {
        message = `VPN 配置錯誤: ${name} (找不到配置)`
      } else {
        message = `VPN 操作失敗: ${name} (${error.message})`
      }
      
      utools.showNotification(message)
      return false
    }
  }
}

// 創建列表項目
function createListItems(vpnList) {
  return vpnList.map(vpn => {
    const statusText = vpn.connected ? '✅ 已連接' : '⭕ 未連接'
    const actionText = vpn.connected ? '點擊斷開' : '點擊連接'
    
    return {
      title: vpn.name,
      description: `${vpn.type} - ${statusText} - ${actionText}`,
      vpnData: vpn
    }
  })
}

// 處理空列表情況
function handleEmptyList(callbackSetList) {
  callbackSetList([{
    title: "未找到 VPN 配置",
    description: "請先在系統設置中配置 VPN"
  }])
}

// 全局變量
let currentCallbackSetList = null
let lastVPNState = null
let refreshTimer = null

// 載入 VPN 列表的共用函數
function loadVPNList(callbackSetList) {
  try {
    const allVPNs = vpnService.getVPNs()
    
    // 儲存當前狀態用於比較
    lastVPNState = JSON.stringify(allVPNs)
    
    if (allVPNs.length === 0) {
      handleEmptyList(callbackSetList)
      return
    }
    
    callbackSetList(createListItems(allVPNs))
  } catch (error) {
    console.error('載入 VPN 列表錯誤:', error)
    callbackSetList([{
      title: "插件錯誤",
      description: `錯誤: ${error.message}`
    }])
  }
}

// 檢查 VPN 狀態是否有變化
function checkVPNStateChange() {
  if (!currentCallbackSetList) return
  
  try {
    const currentVPNs = vpnService.getVPNs()
    const currentState = JSON.stringify(currentVPNs)
    
    if (currentState !== lastVPNState) {
      console.log('檢測到 VPN 狀態變化，刷新列表')
      loadVPNList(currentCallbackSetList)
    }
  } catch (error) {
    console.error('檢查 VPN 狀態錯誤:', error)
  }
}

// 啟動定期檢查
function startVPNMonitoring() {
  if (refreshTimer) {
    clearInterval(refreshTimer)
  }
  
  // 每 2 秒檢查一次 VPN 狀態變化
  refreshTimer = setInterval(checkVPNStateChange, 2000)
  console.log('啟動 VPN 狀態監控')
}

// 停止定期檢查
function stopVPNMonitoring() {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
    console.log('停止 VPN 狀態監控')
  }
}

// uTools 模板插件 list mode 配置
window.exports = {
  "vpn": {
    mode: "list",
    args: {
      // 每次進入插件時都重新載入最新的 VPN 資料
      enter: (action, callbackSetList) => {
        console.log('進入插件，載入最新 VPN 資料')
        currentCallbackSetList = callbackSetList
        loadVPNList(callbackSetList)
        
        // 啟動 VPN 狀態監控
        startVPNMonitoring()
      },
      
      // 搜尋時也重新載入最新資料
      search: (action, searchWord, callbackSetList) => {
        try {
          // 每次搜尋都重新獲取最新的 VPN 狀態
          const allVPNs = vpnService.getVPNs()
          
          if (allVPNs.length === 0) {
            handleEmptyList(callbackSetList)
            return
          }
          
          const filteredVPNs = allVPNs.filter(vpn => {
            const search = searchWord.toLowerCase()
            return vpn.name.toLowerCase().includes(search) || 
                   vpn.type.toLowerCase().includes(search)
          })
          
          callbackSetList(createListItems(filteredVPNs))
        } catch (error) {
          console.error('搜尋錯誤:', error)
        }
      },
      
      select: (action, itemData, callbackSetList) => {
        try {
          if (itemData.vpnData) {
            const vpn = itemData.vpnData
            const success = vpnService.toggleVPN(vpn.name, vpn.connected)
            
            if (success) {
              const message = vpn.connected 
                ? `正在斷開 VPN: ${vpn.name}`
                : `正在連接 VPN: ${vpn.name}...`
              
              utools.showNotification(message)
              
              // 因為 scutil 是非同步的，延長一點時間讓用戶看到狀態變化
              setTimeout(() => {
                utools.hideMainWindow()
              }, 2500) // 從 1500ms 增加到 2500ms
              
            } else {
              const message = vpn.connected 
                ? `斷開 VPN 失敗: ${vpn.name}`
                : `連接 VPN 失敗: ${vpn.name}`
              
              utools.showNotification(message)
            }
          }
        } catch (error) {
          console.error('選擇錯誤:', error)
        }
      },
      
      placeholder: "若此處查無 VPN 請先至作業系統中添加設定"
    }
  }
}

// 監聽插件退出事件，清理定時器
if (typeof utools !== 'undefined') {
  utools.onPluginOut(() => {
    console.log('插件退出，清理監控')
    stopVPNMonitoring()
    currentCallbackSetList = null
    lastVPNState = null
  })
}