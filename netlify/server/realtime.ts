import { WebSocket, WebSocketServer } from 'ws'
import type { Server } from 'node:http'
import { getMatch, deliver, since } from './match'
import { createCommentary, pendingCommentary, summarize } from './ai'
import { connectBus,publish } from './bus'

type Client = { socket:WebSocket, cursor:number, alive:boolean }
type Room = { lines:Map<number,Event>,clients:Set<Client>, reading:boolean,timer?:ReturnType<typeof setTimeout>, stopped:boolean }
const rooms = new Map<string,Room>()
const commentaryJobs = new Set<number>()
let commentaryScanAt = 0
type Event = { type:string,matchId:string,[key:string]:unknown }

function send(client: Client, event: unknown) {
  if (client.socket.readyState !== WebSocket.OPEN) return false
  if (client.socket.bufferedAmount > 512 * 1024) {
    client.socket.close(1013,'Reconnect to resume playback')
    return false
  }
  client.socket.send(JSON.stringify(event),error => { if (error) client.socket.terminate() })
  return true
}
export function receive(event: Event) {
  const room = rooms.get(event.matchId)
  if (!room) return
  if (event.type === 'ball') {
    void drain(event.matchId,room)
  } else if (event.type === 'commentary' && typeof event.seq === 'number') {
    for (const client of room.clients) {
      if (client.cursor >= event.seq) send(client,event)
      else room.lines.set(event.seq,event)
    }
  } else {
    for (const client of room.clients) send(client,event)
  }
}
export function emit(event: Event) {
  receive(event)
  publish(event)
}

async function drain(id: string, room: Room) {
  if (room.reading || !room.clients.size) return
  room.reading = true
  try {
    const clients = [...room.clients]
    let cursor = Math.min(...clients.map(client => client.cursor))
    while (!room.stopped) {
      const rows = await since(id,cursor,256)
      if (!rows.length) break
      for (const event of rows) {
        for (const client of clients) {
          if (event.seq > client.cursor && send(client,event)) {
            client.cursor = event.seq
            const line = room.lines.get(event.seq)
            if (line) send(client,line)
          }
        }
        cursor = event.seq
      }
      if (rows.length < 256) break
    }
  } catch {
    console.error('Delivery replay query failed.')
    for (const client of room.clients) client.socket.close(1011,'Reconnect to resume playback')
  } finally {
    const minimum = Math.min(...[...room.clients].map(client => client.cursor))
    for (const seq of room.lines.keys()) if (seq <= minimum) room.lines.delete(seq)
    room.reading = false
  }
}

async function enrich(ball: Parameters<typeof createCommentary>[0]) {
  if (commentaryJobs.has(ball.id) || commentaryJobs.size >= 6) return
  commentaryJobs.add(ball.id)
  try {
    const event = await createCommentary(ball)
    if (event) emit(event)
  } catch {
    console.error('Could not store delivery commentary.')
  } finally { commentaryJobs.delete(ball.id) }
}

export async function generateBall(id: string, manual = false) {
  const result = await deliver(id,manual)
  if (!result) return null
  emit(result.event)
  const enrichment = Promise.allSettled([
    enrich(result.stored),
    result.updated.status === 'complete' ? summarize(result.updated).then(() => {
      emit({ type:'match_status',matchId:id })
    }).catch(() => console.error('Could not store innings summary.')) : Promise.resolve(),
  ])
  return { event:result.event,enrichment }
}

function startRoom(id: string, room: Room) {
  let simulationAt = 0
  let heartbeatAt = Date.now()+25000
  const tick = async () => {
    if (room.stopped) return
    try {
      const now = Date.now()
      if (now >= simulationAt && id === 'demo') {
        await generateBall(id)
        simulationAt = Date.now()+400
      }
      await drain(id,room)
      if (now >= commentaryScanAt) {
        commentaryScanAt = now+5500
        if (commentaryJobs.size < 6) {
          for (const ball of await pendingCommentary(id,6-commentaryJobs.size)) void enrich(ball)
        }
      }
      if (now >= heartbeatAt) {
        for (const client of room.clients) {
          if (!client.alive) client.socket.terminate()
          else { client.alive = false; client.socket.ping() }
        }
        heartbeatAt = now+25000
      }
    } catch { console.error('Match room tick failed.') }
    if (!room.stopped) room.timer = setTimeout(() => { void tick() }, 300)
  }
  void tick()
}

export function attachRealtime(server: Server) {
  const wss = new WebSocketServer({ noServer:true,maxPayload:1024 })
  server.on('upgrade', (req,socket,head) => {
    const url = new URL(req.url ?? '/', 'http://internal')
    const id = url.searchParams.get('matchId') ?? ''
    const cursor = Number(url.searchParams.get('since') ?? '0')
    const reject = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`)
    socket.on('error',() => socket.destroy())
    if (url.pathname !== '/ws' || !id || !Number.isSafeInteger(cursor) || cursor < 0)
      return reject('400 Bad Request')
    void getMatch(id).then(match => {
      if (socket.destroyed) return
      if (cursor > match.seq) { reject('400 Bad Request');return }
      wss.handleUpgrade(req,socket,head,ws => {
        connectBus(receive)
        const existing = rooms.get(id)
        const room = existing ?? { lines:new Map<number,Event>(),clients:new Set<Client>(),reading:false,stopped:false }
        if (!existing) rooms.set(id,room)
        const client = { socket:ws,cursor,alive:true }
        room.clients.add(client)
        ws.on('pong',() => { client.alive = true })
        ws.on('error',() => ws.terminate())
        ws.on('close',() => {
          room.clients.delete(client)
          if (!room.clients.size) {
            room.stopped = true
            clearTimeout(room.timer)
            rooms.delete(id)
          }
        })
        if (!existing) startRoom(id,room)
        void drain(id,room)
      })
    }).catch(error => reject(error.status === 404 ? '404 Not Found' : '503 Service Unavailable'))
  })
  return () => {
    for (const ws of wss.clients) ws.close(1012,'Server restarting')
  }
}
