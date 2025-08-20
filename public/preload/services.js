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
      
      execSync(command, { timeout: 5000 }) // 命令本身的 timeout 縮短
      return true
    } catch (error) {
      console.error(`VPN 操作失敗:`, error.message)
      
      // 根據錯誤類型提供更具體的通知
      let message = `VPN 操作失敗: ${name}`
      
      if (error.code === 'TIMEOUT') {
        message = `VPN 命令超時: ${name} (5秒內未響應)`
      } else if (error.message.includes('timeout')) {
        message = `VPN 命令超時: ${name} (請檢查系統狀態)`
      } else if (error.message.includes('No such file')) {
        message = `VPN 配置錯誤: ${name} (找不到配置)`
      } else {
        message = `VPN 操作失敗: ${name} (${error.message})`
      }
      
      utools.showNotification(message)
      return false
    }
  },

  // 檢查特定 VPN 的連接狀態
  checkVPNConnection(name) {
    try {
      const vpns = this.getVPNs()
      const vpn = vpns.find(v => v.name === name)
      return vpn ? vpn.connected : false
    } catch (error) {
      console.error('檢查 VPN 連接狀態失敗:', error)
      return false
    }
  },

  // 等待 VPN 連接完成（帶 timeout）
  async waitForVPNConnection(name, timeoutMs = 10000) {
    console.log(`開始監控 VPN ${name} 連接狀態，超時設定: ${timeoutMs}ms`)
    
    // 保存 this 引用
    const self = this
    
    return new Promise((resolve, reject) => {
      const startTime = Date.now()
      const checkInterval = 1000 // 每秒檢查一次
      let checkCount = 0
      
      const checkStatus = () => {
        try {
          checkCount++
          console.log(`執行 checkStatus 第 ${checkCount} 次`)
          const isConnected = self.checkVPNConnection(name)
          const elapsed = Date.now() - startTime
          
          console.log(`檢查第 ${checkCount} 次: VPN ${name} 狀態 = ${isConnected ? '已連接' : '未連接'}, 已耗時 ${elapsed}ms`)
          
          if (isConnected) {
            console.log(`VPN ${name} 連接成功！耗時 ${elapsed}ms`)
            console.log('準備 resolve 成功結果')
            resolve({ success: true, elapsed })
          } else if (elapsed >= timeoutMs) {
            console.log(`VPN ${name} 連接超時！耗時 ${elapsed}ms，超過 ${timeoutMs}ms 限制`)
            console.log('準備 resolve 超時結果')
            const result = { success: false, elapsed, timeout: true }
            console.log('超時結果對象:', result)
            resolve(result)
          } else {
            // 繼續檢查
            console.log(`VPN ${name} 還未連接，${checkInterval}ms 後再次檢查...`)
            setTimeout(checkStatus, checkInterval)
          }
        } catch (error) {
          console.error('checkStatus 執行錯誤:', error)
          reject(error)
        }
      }
      
      // 開始檢查
      console.log('設置第一次檢查定時器')
      setTimeout(checkStatus, checkInterval)
    })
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
            
            if (vpn.connected) {
              // 斷開 VPN（簡單快速）
              const success = vpnService.toggleVPN(vpn.name, vpn.connected)
              if (success) {
                utools.showNotification(`正在斷開 VPN: ${vpn.name}`)
                setTimeout(() => {
                  utools.hideMainWindow()
                }, 2000)
              } else {
                utools.showNotification(`斷開 VPN 失敗: ${vpn.name}`)
              }
            } else {
              // 連接 VPN（需要檢查 timeout）
              const success = vpnService.toggleVPN(vpn.name, vpn.connected)
              if (success) {
                utools.showNotification(`正在連接 VPN: ${vpn.name}...`)
                
                // 使用標誌來追蹤是否已經關閉
                let windowClosed = false
                
                // 開始等待連接完成，檢查 10 秒 timeout
                console.log('開始調用 waitForVPNConnection')
                const connectionPromise = vpnService.waitForVPNConnection(vpn.name, 10000)
                console.log('waitForVPNConnection 返回了 Promise:', connectionPromise)
                
                connectionPromise.then(result => {
                  console.log('Promise 回調執行，結果:', result)
                  
                  if (windowClosed) {
                    console.log('窗口已關閉，跳過處理')
                    return // 避免重複操作
                  }
                  
                  console.log('檢查結果 - success:', result.success, 'timeout:', result.timeout)
                  
                  if (result.success) {
                    console.log('顯示連接成功通知')
                    utools.showNotification(`VPN 連接成功: ${vpn.name} (${Math.round(result.elapsed/1000)}秒)`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 1500)
                  } else if (result.timeout) {
                    console.log('顯示連接超時通知')
                    utools.showNotification(`VPN 連接超時: ${vpn.name} (10秒內未完成，請檢查網路或認證資訊)`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 3000)
                  } else {
                    console.log('未知結果狀態:', result)
                    utools.showNotification(`VPN 連接狀態未知: ${vpn.name}`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 2000)
                  }
                }).catch(error => {
                  console.error('waitForVPNConnection Promise 錯誤:', error)
                  if (!windowClosed) {
                    utools.showNotification(`VPN 連接檢查失敗: ${vpn.name}`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 2000)
                  }
                })
                
                // 11秒後如果還沒有結果才提示並關閉（給 10秒超時檢查機會）
                setTimeout(() => {
                  if (!windowClosed) {
                    utools.showNotification(`VPN 狀態未明，請稍後檢查`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 2000)
                  }
                }, 11000)
                
              } else {
                utools.showNotification(`連接 VPN 失敗: ${vpn.name}`)
              }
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