const fs = require('node:fs')
const path = require('node:path')
const { execSync } = require('node:child_process')

// 通过 window 对象向渲染进程注入 nodejs 能力
window.services = {
  // 读文件
  readFile (file) {
    return fs.readFileSync(file, { encoding: 'utf-8' })
  },

  // VPN 相关功能
  // 获取所有 VPN 配置
  getVPNs() {
    try {
      // 使用 scutil 命令获取所有 VPN 配置
      const output = execSync('scutil --nc list').toString()
      const vpnList = []
      const lines = output.split('\n')

      lines.forEach(line => {
        if (line.includes('VPN')) {
          // 提取 VPN 名称和状态
          const match = line.match(/\"([^\"]+)\".*?(Connected|Disconnected)/)
          if (match) {
            vpnList.push({
              name: match[1],
              connected: match[2] === 'Connected'
            })
          }
        }
      })

      return vpnList
    } catch (error) {
      console.error('获取 VPN 列表失败:', error)
      return []
    }
  },

  // 连接 VPN
  connectVPN(name) {
    try {
      execSync(`scutil --nc start \"${name}\"`)
      return true
    } catch (error) {
      console.error(`连接 VPN ${name} 失败:`, error)
      return false
    }
  },

  // 断开 VPN
  disconnectVPN(name) {
    try {
      execSync(`scutil --nc stop \"${name}\"`)
      return true
    } catch (error) {
      console.error(`断开 VPN ${name} 失败:`, error)
      return false
    }
  },
  // 文本写入到下载目录
  writeTextFile (text) {
    const filePath = path.join(window.utools.getPath('downloads'), Date.now().toString() + '.txt')
    fs.writeFileSync(filePath, text, { encoding: 'utf-8' })
    return filePath
  },
  // 图片写入到下载目录
  writeImageFile (base64Url) {
    const matchs = /^data:image\/([a-z]{1,20});base64,/i.exec(base64Url)
    if (!matchs) return
    const filePath = path.join(window.utools.getPath('downloads'), Date.now().toString() + '.' + matchs[1])
    fs.writeFileSync(filePath, base64Url.substring(matchs[0].length), { encoding: 'base64' })
    return filePath
  }
}
