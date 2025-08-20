const { execSync } = require('node:child_process')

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
      utools.showNotification(`獲取 VPN 列表失敗: ${error.message}`)
      return []
    }
  },

  toggleVPN(name, isConnected) {
    try {
      const command = isConnected 
        ? `scutil --nc stop "${name}"`
        : `scutil --nc start "${name}"`
      
      execSync(command, { timeout: 3000 }) 
      return true
    } catch (error) {
      console.error(`VPN 操作失敗:`, error.message)      
      utools.showNotification(`VPN 操作失敗: ${name} (${error.message})`)
      return false
    }
  },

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

  async waitForVPNConnection(name, timeoutMs = 10000) {    
    const self = this
    
    return new Promise((resolve, reject) => {
      const startTime = Date.now()
      const checkInterval = 1000
      let checkCount = 0
      
      const checkStatus = () => {
        try {
          checkCount++
          const isConnected = self.checkVPNConnection(name)
          const elapsed = Date.now() - startTime
                    
          if (isConnected) {
            resolve({ success: true, elapsed })
          } else if (elapsed >= timeoutMs) {
            const result = { success: false, elapsed, timeout: true }
            resolve(result)
          } else {
            setTimeout(checkStatus, checkInterval)
          }
        } catch (error) {
          console.error('checkStatus error:', error)
          reject(error)
        }
      }
      setTimeout(checkStatus, checkInterval)
    })
  }
}

function createListItems(vpnList) {
  return vpnList.map(vpn => {
    const nameText = vpn.connected ? `✅ ${vpn.name}` : `${vpn.name}`

    return {
      title: nameText,
      description: vpn.type,
      vpnData: vpn
    }
  })
}

function handleEmptyList(callbackSetList) {
  callbackSetList([{
    title: "未找到 VPN 配置",
    description: "請先在系統設置中配置 VPN"
  }])
}

let currentCallbackSetList = null
let lastVPNState = null
let refreshTimer = null

function loadVPNList(callbackSetList) {
  try {
    const allVPNs = vpnService.getVPNs()
    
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

function checkVPNStateChange() {
  if (!currentCallbackSetList) return
  
  try {
    const currentVPNs = vpnService.getVPNs()
    const currentState = JSON.stringify(currentVPNs)
    
    if (currentState !== lastVPNState) {
      loadVPNList(currentCallbackSetList)
    }
  } catch (error) {
    console.error('檢查 VPN 狀態錯誤:', error)
  }
}

function startVPNMonitoring() {
  if (refreshTimer) {
    clearInterval(refreshTimer)
  }
  
  refreshTimer = setInterval(checkVPNStateChange, 2000)
}

function stopVPNMonitoring() {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

window.exports = {
  "vpn": {
    mode: "list",
    args: {
      placeholder: "若此處查無 VPN 請先至作業系統中添加設定",

      enter: (action, callbackSetList) => {
        currentCallbackSetList = callbackSetList
        loadVPNList(callbackSetList)
        
        startVPNMonitoring()
      },
      
      search: (action, searchWord, callbackSetList) => {
        try {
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
                const connectionPromise = vpnService.waitForVPNConnection(vpn.name, 10000)
            
                connectionPromise.then(result => {                  
                  if (windowClosed) {
                    return // 避免重複操作
                  }
                                    
                  if (result.success) {
                    utools.showNotification(`VPN 連接成功: ${vpn.name}`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 1500)
                  } else if (result.timeout) {
                    utools.showNotification(`VPN 連接超時: ${vpn.name} (10秒內未完成，請檢查網路或認證資訊)`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 3000)
                  } else {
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
    }
  }
}

if (typeof utools !== 'undefined') {
  utools.onPluginOut(() => {
    stopVPNMonitoring()
    currentCallbackSetList = null
    lastVPNState = null
  })
}