const fs = require('node:fs')
const path = require('node:path')
const { execSync } = require('node:child_process')

// 通過 window 對象向渲染進程注入 nodejs 能力
window.services = {
  // 讀文件
  readFile (file) {
    return fs.readFileSync(file, { encoding: 'utf-8' })
  },

  // VPN 相關功能
  // 獲取所有 VPN 配置
  getVPNs() {
    try {
      // 使用 scutil 命令獲取所有網路配置
      const output = execSync('scutil --nc list').toString()
      const vpnList = []
      const lines = output.split('\n')

      lines.forEach(line => {
        // 匹配各種 VPN 類型：VPN, IPSec, L2TP, PPTP, IKEv2
        if (line.match(/(VPN|IPSec|L2TP|PPTP|IKEv2)/i)) {
          // 提取配置名稱、類型和狀態
          const nameMatch = line.match(/"([^"]+)"/)
          const statusMatch = line.match(/(Connected|Disconnected)/)
          const typeMatch = line.match(/\(([^)]+)\)/)
          
          if (nameMatch) {
            const vpn = {
              name: nameMatch[1],
              connected: statusMatch ? statusMatch[1] === 'Connected' : false,
              type: typeMatch ? typeMatch[1] : 'VPN',
              id: line.split('*')[1]?.trim() || nameMatch[1]
            }
            
            // 過濾重複項目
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

  // 連接 VPN
  connectVPN(name) {
    try {
      const result = execSync(`scutil --nc start "${name}"`, { timeout: 10000 })
      console.log(`VPN ${name} 連接命令執行:`, result.toString())
      
      // 等待一小段時間後檢查狀態
      setTimeout(() => {
        this.getVPNStatus(name)
      }, 2000)
      
      return true
    } catch (error) {
      console.error(`連接 VPN ${name} 失敗:`, error.message)
      return false
    }
  },

  // 斷開 VPN
  disconnectVPN(name) {
    try {
      const result = execSync(`scutil --nc stop "${name}"`, { timeout: 5000 })
      console.log(`VPN ${name} 斷開命令執行:`, result.toString())
      return true
    } catch (error) {
      console.error(`斷開 VPN ${name} 失敗:`, error.message)
      return false
    }
  },

  // 獲取特定 VPN 的詳細狀態
  getVPNStatus(name) {
    try {
      const output = execSync(`scutil --nc status "${name}"`).toString()
      return output.trim()
    } catch (error) {
      console.error(`獲取 VPN ${name} 狀態失敗:`, error)
      return 'Unknown'
    }
  },

  // 獲取系統網路配置資訊
  getNetworkInfo() {
    try {
      const routes = execSync('netstat -rn -f inet').toString()
      const interfaces = execSync('ifconfig').toString()
      return { routes, interfaces }
    } catch (error) {
      console.error('獲取網路資訊失敗:', error)
      return { routes: '', interfaces: '' }
    }
  }
}