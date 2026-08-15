// ============================================================================
//  zapo-js — app de TESTE para EasyPanel
//  A lib zapo-js é uma biblioteca; este arquivo é o "app casca" que a consome.
//  O que ele faz:
//    1. Sobe um servidor HTTP (para o EasyPanel expor um domínio e para você
//       ver o QR Code no navegador — em servidor headless não dá pra ler o QR
//       do terminal com conforto).
//    2. Conecta ao WhatsApp Web via zapo-js, guardando a sessão em SQLite
//       (arquivo em ./.auth — MONTE UM VOLUME nesse caminho no EasyPanel,
//       senão a sessão some a cada deploy e você refaz o pareamento).
//    3. Bot mínimo: se receber "ping" numa conversa, responde "pong".
//
//  Referência da API: https://zapo.to  (nomes de eventos/métodos seguem a v1.x)
// ============================================================================

import { ConsoleLogger, createStore, WaClient } from 'zapo-js'
import { createSqliteStore } from '@zapo-js/store-sqlite'
import http from 'node:http'
import fs from 'node:fs'
import QRCode from 'qrcode'

// Garante que a pasta da sessão exista: o better-sqlite3 NÃO cria diretórios,
// então abrir '.auth/state.sqlite' sem a pasta '.auth' quebra na inicialização.
// (No EasyPanel esta pasta é o ponto de montagem do volume.)
fs.mkdirSync('.auth', { recursive: true })

// --- Store persistente (SQLite) --------------------------------------------
// Tudo em um único backend SQLite. Simples e sem serviço externo — ideal para
// testar. Para produção/multi-sessão, troque por Redis/Postgres (veja o guia).
const store = createStore({
    backends: {
        sqlite: createSqliteStore({ path: '.auth/state.sqlite' })
    },
    providers: {
        auth: 'sqlite',
        signal: 'sqlite',
        preKey: 'sqlite',
        session: 'sqlite',
        identity: 'sqlite',
        senderKey: 'sqlite',
        appState: 'sqlite',
        privacyToken: 'sqlite',
        messages: 'sqlite', // 'none' para não arquivar mensagens
        threads: 'sqlite',   // 'none' para pular
        contacts: 'sqlite'   // 'none' para pular
    }
})

const client = new WaClient({ store, sessionId: 'default' }, new ConsoleLogger('info'))

// --- Estado exposto na página HTTP -----------------------------------------
let lastQrDataUrl = null
let status = 'starting' // starting | waiting_qr | paired

client.on('auth_qr', async ({ qr }) => {
    status = 'waiting_qr'
    lastQrDataUrl = await QRCode.toDataURL(qr)
    console.log('[zapo] Novo QR gerado — abra o domínio do app no navegador para escanear.')
})

client.on('auth_paired', ({ credentials }) => {
    status = 'paired'
    lastQrDataUrl = null
    console.log('[zapo] Pareado com sucesso como', credentials.meJid)
})

client.on('message', async (event) => {
    if (event.message?.conversation === 'ping') {
        await client.message.send(event.key.remoteJid, 'pong 🏓')
        console.log('[zapo] respondi "pong" para', event.key.remoteJid)
    }
})

// --- Servidor HTTP: /health (checagem) + / (página do QR) ------------------
const server = http.createServer((req, res) => {
    if (req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' })
        return res.end(JSON.stringify({ status }))
    }

    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })

    if (status === 'paired') {
        return res.end(`<!doctype html><meta charset="utf-8">
      <div style="font-family:sans-serif;text-align:center;padding:48px">
        <h1>zapo conectado ✅</h1>
        <p>Sessão pareada. Mande <b>ping</b> no WhatsApp para receber <b>pong</b>.</p>
      </div>`)
    }

    if (lastQrDataUrl) {
        return res.end(`<!doctype html><meta charset="utf-8">
      <div style="font-family:sans-serif;text-align:center;padding:40px">
        <h1>Escaneie o QR com o WhatsApp</h1>
        <p>WhatsApp &rarr; Aparelhos conectados &rarr; Conectar um aparelho</p>
        <img src="${lastQrDataUrl}" alt="QR" style="width:320px;height:320px" />
        <p style="color:#888">A página recarrega sozinha; se o QR expirar, aguarde o próximo.</p>
        <script>setTimeout(function(){location.reload()}, 20000)</script>
      </div>`)
    }

    return res.end(`<!doctype html><meta charset="utf-8">
    <div style="font-family:sans-serif;text-align:center;padding:48px">
      <h1>Iniciando zapo…</h1>
      <script>setTimeout(function(){location.reload()}, 3000)</script>
    </div>`)
})

const PORT = process.env.PORT || 3000
server.listen(PORT, () => console.log('[http] ouvindo na porta', PORT))

// --- Conecta ---------------------------------------------------------------
await client.connect()
