/**
 * J08 真实后端联调入口：同源 HTTPS 静态服务 + /api 反向代理。
 *
 * - 静态资源来自 Vite 生产构建产物（dist/），SPA 回退到 index.html。
 * - /api/** 透传到真实后端（默认 http://127.0.0.1:8080），Cookie 与响应头原样转发。
 * - TLS 证书来自 PFX（`REAL_TLS_PFX`，PowerShell `New-SelfSignedCertificate` +
 *   `Export-PfxCertificate` 生成），密码经 `REAL_TLS_PASS`。未提供 PFX 时退化为 HTTP，
 *   便于无证书环境先跑通链路。
 *
 * 用法：node scripts/real-entry.mjs   （由 playwright.real.config.ts 的 webServer 启动）
 */
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const port = Number(process.env.REAL_PORT || 5199)
const distDir = process.env.REAL_DIST_DIR || path.join(root, 'dist')
const backendUrl = process.env.REAL_BACKEND || 'http://127.0.0.1:8080'
const backend = new URL(backendUrl)
const pfxPath = process.env.REAL_TLS_PFX || ''
const pfxPass = process.env.REAL_TLS_PASS || ''

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
  let file = path.join(distDir, urlPath)
  if (!file.startsWith(distDir)) {
    res.writeHead(403).end()
    return
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(distDir, 'index.html')
  }
  const ext = path.extname(file).toLowerCase()
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
  fs.createReadStream(file).pipe(res)
}

const server = pfxPath
  ? https.createServer(
      { pfx: fs.readFileSync(pfxPath), passphrase: pfxPass },
      (req, res) => (req.url.startsWith('/api/') ? proxy(req, res) : serveStatic(req, res))
    )
  : http.createServer((req, res) => (req.url.startsWith('/api/') ? proxy(req, res) : serveStatic(req, res)))

function proxy(req, res) {
  const target = new URL(req.url, backendUrl)
  // 保留浏览器原始 Host（同源反代）：后端 CSRF 同源校验依赖 Origin 与 Host 一致，
  // 若改写为上游地址会导致 Origin/Host 不匹配、登录被 403 拒绝。
  const headers = { ...req.headers }
  const upstream = http.request(
    {
      hostname: backend.hostname,
      port: backend.port,
      path: target.pathname + target.search,
      method: req.method,
      headers
    },
    (up) => {
      res.writeHead(up.statusCode, up.headers)
      up.pipe(res)
    }
  )
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ code: 502, message: 'Bad Gateway: backend unavailable' }))
  })
  req.pipe(upstream)
}

server.listen(port, '127.0.0.1', () => {
  console.log(`real-entry listening on ${pfxPath ? 'https' : 'http'}://127.0.0.1:${port} -> ${backendUrl}`)
})
