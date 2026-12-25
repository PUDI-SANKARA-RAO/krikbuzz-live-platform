import { useEffect,useRef,useState } from 'react'
import { useQuery,useQueryClient } from '@tanstack/react-query'
import { api,matchPath,type Ball,type Centre,type Chat } from './api'

const offlineKey = 'krikbuzz-offline-score'
const centreKey = ['centre']
function cached():Centre|undefined {
  try { return JSON.parse(localStorage.getItem(offlineKey) ?? 'null') ?? undefined } catch { return undefined }
}
function cache(data:Centre) {
  try { localStorage.setItem(offlineKey,JSON.stringify(data)) } catch { /* storage disabled */ }
}

export function useLive(active:boolean) {
  const client = useQueryClient()
  const [connection,setConnection] = useState('Connecting')
  const [visible,setVisible] = useState(!document.hidden)
  const cursor = useRef<number|null>(null)
  const [watching,setWatching] = useState(localStorage.getItem('krikbuzz-wickets') === 'yes')
  const watchRef = useRef(watching)
  useEffect(() => { watchRef.current = watching },[watching])
  const centre = useQuery({
    queryKey:centreKey,enabled:active,retry:2,placeholderData:active ? cached : undefined,
    queryFn:async ({ signal }) => {
      const data = await api<Centre>(matchPath,{ signal })
      const current = client.getQueryData<Centre>(centreKey)
      if (current && current.match.seq > data.match.seq) return current
      cache(data)
      return data
    },
  })
  useEffect(() => {
    const visibility = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange',visibility)
    return () => document.removeEventListener('visibilitychange',visibility)
  },[])
  const ready = Boolean(centre.data && !centre.isPlaceholderData)
  useEffect(() => {
    if (!active || !visible || !ready) return
    let closed = false
    let retries = 0
    let socket: WebSocket | undefined
    let timer: ReturnType<typeof setTimeout>
    cursor.current ??= client.getQueryData<Centre>(centreKey)?.match.seq ?? 0
    const connect = () => {
      setConnection(navigator.onLine ? 'Connecting' : 'Offline')
      const url = new URL('/ws',location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      url.searchParams.set('matchId','demo')
      url.searchParams.set('since',String(cursor.current ?? 0))
      socket = new WebSocket(url)
      socket.onopen = () => {
        setConnection('Connected')
        retries = 0
        void client.invalidateQueries({ queryKey:['chat'] })
      }
      socket.onmessage = ({ data }) => {
        let message
        try { message = JSON.parse(data) } catch { socket?.close();return }
        if (message.type === 'ball') {
          const ball = message as Ball
          if (ball.seq <= (cursor.current ?? 0)) return
          if (ball.seq !== (cursor.current ?? 0) + 1) { socket?.close();return }
          client.setQueryData<Centre>(centreKey,previous => {
            if (!previous || previous.match.seq >= ball.seq) return previous
            const next = { ...previous,match:{ ...previous.match,seq:ball.seq },
              score:ball.score,recent:[ball,...previous.recent].slice(0,24) }
            cache(next)
            return next
          })
          if (ball.is_wicket && watchRef.current && 'Notification' in window && Notification.permission === 'granted'
              && ball.seq > Number(localStorage.getItem('last-wicket') ?? 0)
              && Date.now()-Date.parse(ball.createdAt) < 6000) {
            localStorage.setItem('last-wicket',String(ball.seq))
            void navigator.serviceWorker?.ready.then(registration =>
              registration.showNotification('Wicket!',{ body:`${ball.bowler} bowls ${ball.batter}.`,tag:`wicket-${ball.seq}`,icon:'/mark.svg' }),
            ).catch(() => console.warn('Wicket notification failed.'))
          }
          cursor.current = ball.seq
          if (ball.ball === 1 || (ball.is_legal && ball.ball === 6) || ball.score.inningsStatus === 'complete') {
            void client.invalidateQueries({ queryKey:centreKey })
            void client.invalidateQueries({ queryKey:['picks'] })
          }
          if ((ball.is_legal && ball.ball === 6) || ball.score.inningsStatus === 'complete')
            void client.invalidateQueries({ queryKey:['board'] })
        } else if (message.type === 'commentary') {
          client.setQueryData<Centre>(centreKey, previous => {
            if (!previous) return previous
            const next = { ...previous,recent:previous.recent.map(ball => ball.seq === message.seq ? { ...ball,commentary:message.text } : ball) }
            cache(next)
            return next
          })
        } else if (message.type === 'chat') {
          client.setQueryData<Chat[]>(['chat'], previous => mergeChat(previous ?? [],message.message))
        } else if (message.type === 'match_status') {
          void client.invalidateQueries({ queryKey:centreKey })
        }
      }
      socket.onclose = () => {
        if (closed) return
        setConnection(navigator.onLine ? 'Reconnecting' : 'Offline')
        timer = setTimeout(connect,Math.min(1000*2**retries++,12000))
      }
    }
    connect()
    return () => { closed = true;clearTimeout(timer);socket?.close() }
  },[active,visible,ready,client])
  const toggleNotifications = async () => {
    if (watching) {
      localStorage.removeItem('krikbuzz-wickets');setWatching(false);return
    }
    if (!('Notification' in window)) throw new Error('This browser does not support notifications.')
    if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications are blocked by your browser settings.')
    localStorage.setItem('krikbuzz-wickets','yes');setWatching(true)
  }
  return { centre,connection:visible ? connection : 'Paused',watching,toggleNotifications }
}
export function mergeChat(history:Chat[],message:Chat) {
  return history.some(item => item.id === message.id) ? history : [...history,message].sort((a,b) => a.id-b.id).slice(-100)
}
