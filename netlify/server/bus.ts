import { createClient } from 'redis'
import { randomUUID } from 'node:crypto'

type Event = { type:string, matchId:string, [key:string]:unknown }
const channel = 'krikbuzz:match-events'
const instance = randomUUID()
const url = process.env.REDIS_URL
let publisher: ReturnType<typeof createClient> | undefined
let connecting = false

export function connectBus(receive: (event: Event) => void) {
  if (!url || connecting) return
  connecting = true
  publisher = createClient({ url, disableOfflineQueue:true, socket:{ connectTimeout:2500 } })
  const subscriber = publisher.duplicate()
  for (const client of [publisher,subscriber]) {
    client.on('error',() => console.warn('Redis connection unavailable.'))
    void client.connect().catch(() => console.warn('Redis connection could not be opened.'))
  }
  subscriber.on('ready', () => {
    void subscriber.subscribe(channel, raw => {
      try {
        const packet = JSON.parse(raw)
        if (packet.source !== instance && typeof packet.event?.matchId === 'string') receive(packet.event)
      } catch {
        console.warn('Ignored malformed realtime packet.')
      }
    }).catch(() => console.warn('Redis subscription could not be started.'))
  })
}
export function publish(event: Event) {
  if (publisher?.isReady) {
    void publisher.publish(channel,JSON.stringify({ source:instance,event })).catch(() => console.warn('Redis publish failed.'))
  }
}

export async function redisLimit(userId: string) {
  if (!publisher?.isReady) return true
  try {
    const allowed = await publisher.eval(`
      local clock=redis.call('TIME')
      local now=clock[1]*1000+math.floor(clock[2]/1000)
      redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now-10000)
      if redis.call('ZCARD',KEYS[1]) >= 5 then return 0 end
      redis.call('ZADD',KEYS[1],now,ARGV[1])
      redis.call('PEXPIRE',KEYS[1],10000)
      return 1
    `,{ keys:[`krikbuzz:chat:${userId}`],arguments:[randomUUID()] })
    return allowed === 1
  } catch {
    console.warn('Redis chat limit unavailable, applying PostgreSQL limit.')
    return true
  }
}
