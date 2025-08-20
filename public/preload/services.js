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
      console.error('获取 VPN 列表失败:', error)
      utools.showNotification(`获取 VPN 列表失败: ${error.message}`)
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
      console.error(`VPN 操作失败:`, error.message)      
      utools.showNotification(`VPN 操作失败: ${name} (${error.message})`)
      return false
    }
  },

  checkVPNConnection(name) {
    try {
      const vpns = this.getVPNs()
      const vpn = vpns.find(v => v.name === name)
      return vpn ? vpn.connected : false
    } catch (error) {
      console.error('检查 VPN 连接状态失败:', error)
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
      description: "请先在系统设置中配置 VPN"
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
    console.error('加载 VPN 列表错误:', error)
    callbackSetList([{
      title: "插件错误",
      description: `错误: ${error.message}`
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
    console.error('检查 VPN 状态错误:', error)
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
      placeholder: "若此处未找到 VPN，请先在操作系统中添加设置",

      enter: (action, callbackSetList) => {
        currentCallbackSetList = callbackSetList
        loadVPNList(callbackSetList)
        
        startVPNMonitoring()
      },
      
      search: (action, searchWord, callbackSetList) => {
        try {
          const allVPNs = vpnService.getVPNs()
          
          if (allVPNs.length === 0) {
            return
          }
          
          const filteredVPNs = allVPNs.filter(vpn => {
            const search = searchWord.toLowerCase()
            return vpn.name.toLowerCase().includes(search) || 
                   vpn.type.toLowerCase().includes(search)
          })
          
          callbackSetList(createListItems(filteredVPNs))
        } catch (error) {
          console.error('搜索错误:', error)
        }
      },
      
      select: (action, itemData, callbackSetList) => {
        try {
          if (itemData.vpnData) {
            const vpn = itemData.vpnData
            
            if (vpn.connected) {
              const success = vpnService.toggleVPN(vpn.name, vpn.connected)
              if (success) {
                utools.showNotification(`断开 VPN: ${vpn.name}`)
                setTimeout(() => {
                  utools.hideMainWindow()
                }, 2000)
              } else {
                utools.showNotification(`断开 VPN 失败: ${vpn.name}`)
              }
            } else {
              // 連接 VPN（需要檢查 timeout）
              const success = vpnService.toggleVPN(vpn.name, vpn.connected)
              if (success) {
                utools.showNotification(`正在连接 VPN: ${vpn.name}...`)
                
                // 使用標誌來追蹤是否已經關閉
                let windowClosed = false
                
                // 開始等待連接完成，檢查 10 秒 timeout
                const connectionPromise = vpnService.waitForVPNConnection(vpn.name, 10000)
            
                connectionPromise.then(result => {                  
                  if (windowClosed) {
                    return // 避免重複操作
                  }
                                    
                  if (result.success) {
                    utools.showNotification(`VPN 连接成功: ${vpn.name}`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 1500)
                  } else if (result.timeout) {
                    utools.showNotification(`VPN 连接超时: ${vpn.name} (请检查网络或认证信息)`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 3000)
                  } else {
                    utools.showNotification(`VPN 连接状态未知: ${vpn.name}`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 2000)
                  }
                }).catch(error => {
                  console.error('waitForVPNConnection Promise 错误:', error)
                  if (!windowClosed) {
                    utools.showNotification(`VPN 连接检查失败: ${vpn.name}`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 2000)
                  }
                })
                
                // 11秒後如果還沒有結果才提示並關閉（給 10秒超時檢查機會）
                setTimeout(() => {
                  if (!windowClosed) {
                    utools.showNotification(`VPN 状态不明，请稍后检查`)
                    windowClosed = true
                    setTimeout(() => {
                      utools.hideMainWindow()
                    }, 2000)
                  }
                }, 11000)
                
              } else {
                utools.showNotification(`连接 VPN 失败: ${vpn.name}`)
              }
            }
          }
        } catch (error) {
          console.error('选择错误:', error)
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