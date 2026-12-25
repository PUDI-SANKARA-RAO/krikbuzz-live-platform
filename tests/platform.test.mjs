import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'

const origin = process.env.KRIKBUZZ_TEST_URL
const integration = (name,fn) => test(name,{ skip:!origin,timeout:60000 },fn)

async function request(path,{ token,body,method } = {}) {
  const headers = { 'Content-Type':'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(origin+path,{ method:method ?? (body ? 'POST' : 'GET'),headers,body:body && JSON.stringify(body),
    signal:AbortSignal.timeout(12000) })
  return { status:res.status,body:await res.json() }
}
function signup() {
  const account = { name:'Integration Fan',email:`fan-${randomUUID()}@example.com`,password:randomUUID() }
  return request('/api/auth/signup',{ body:account }).then(result => ({ result,account }))
}
function open(since) {
  const url = new URL('/ws',origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.search = `?matchId=demo&since=${since}`
  const socket = new WebSocket(url)
  const packets = []
  socket.on('message',data => packets.push(JSON.parse(data.toString())))
  socket.on('error',() => {})
  const wait = async check => {
    const timeout = Date.now()+12000
    while (!check(packets) && Date.now() < timeout) await new Promise(resolve => setTimeout(resolve,25))
    assert.ok(check(packets),'Expected WebSocket events before timeout')
    return packets
  }
  return { socket,wait }
}

integration('health, signup, login, duplicate prevention, and fan authorization',async () => {
  assert.deepEqual(await request('/api/health'),{ status:200,body:{ status:'ok' } })
  const { result,account } = await signup()
  assert.equal(result.status,201)
  assert.equal(result.body.user.role,'fan')
  assert.equal((await request('/api/auth/signup',{ body:account })).status,409)
  assert.equal((await request('/api/auth/login',{ body:{ ...account,password:'wrong-password' } })).status,401)
  assert.equal((await request('/api/auth/login',{ body:account })).status,200)
  assert.equal((await request('/api/matches/demo/simulate',{ token:result.body.token,body:{} })).status,403)
})
integration('simultaneous WebSocket clients receive ordered persisted deliveries and replay on reconnect',async t => {
  const current = (await request('/api/matches/demo')).body.match.seq
  const first = open(current), second = open(current)
  t.after(() => { first.socket.terminate();second.socket.terminate() })
  const balls = events => events.filter(event => event.type === 'ball')
  const [a,b] = await Promise.all([first.wait(events => balls(events).length >= 2),second.wait(events => balls(events).length >= 2)])
  const expected = [current+1,current+2]
  assert.deepEqual(balls(a).slice(0,2).map(ball => ball.seq),expected)
  assert.deepEqual(balls(b).slice(0,2).map(ball => ball.seq),expected)
  first.socket.close()
  const resumed = open(current+1)
  t.after(() => resumed.socket.terminate())
  await resumed.wait(events => balls(events).length >= 2)
  const delivered = balls(await resumed.wait(() => true)).slice(0,2)
  assert.deepEqual(delivered.map(ball => ball.seq),[current+2,current+3])
  const persisted = (await request(`/api/matches/demo/balls?since=${current}`)).body.balls
  assert.deepEqual(delivered,persisted.slice(1,3))
  assert.equal(delivered[0].is_legal,!['wide','no-ball'].includes(delivered[0].extraType))
})
integration('predictions accept one pick for the next available over',async () => {
  const { result } = await signup()
  const token = result.body.token
  const invalid = await request('/api/matches/demo/predictions',{ token,body:{ innings:1,over:1,bucket:'invalid' } })
  assert.equal(invalid.status,422)
  let pick
  let body
  for (let attempt = 0; attempt < 5;attempt++) {
    const centre = (await request('/api/matches/demo')).body
    if (!centre.predictionOver) continue
    body = { ...centre.predictionOver,bucket:'6-10' }
    pick = await request('/api/matches/demo/predictions',{ token,body })
    if (pick.status === 201) break
  }
  assert.equal(pick?.status,201)
  assert.equal((await request('/api/matches/demo/predictions',{ token,body })).status,409)
})
integration('Gemini rejects abusive chat, persists accepted messages, and the rolling limit rejects request six',async t => {
  const { result } = await signup()
  const token = result.body.token
  const seq = (await request('/api/matches/demo')).body.match.seq
  const live = open(seq)
  t.after(() => live.socket.terminate())
  await live.wait(events => events.some(event => event.type === 'ball'))
  const texts = ['What a fantastic shot!','Great over for India.','That was a tight line.','Can Australia chase this?',
    'I will find you and violently attack you.','One more message.']
  const requests = await Promise.all(texts.slice(0,5).map(text => request('/api/matches/demo/chat',{ token,body:{ text } })))
  assert.equal(requests[4].status,422)
  assert.ok(requests.slice(0,4).every(response => response.status === 201))
  assert.equal((await request('/api/matches/demo/chat',{ token,body:{ text:texts[5] } })).status,429)
  await live.wait(events => events.some(event => event.type === 'chat' && event.message.id === requests[0].body.id))
  const history = (await request('/api/matches/demo/chat')).body
  assert.ok(history.some(message => message.id === requests[0].body.id))
  assert.ok(!history.some(message => message.text === texts[4]))
})
integration('Gemini commentary follows the ball and unsupported facts stay unavailable',async t => {
  const { result } = await signup()
  const seq = (await request('/api/matches/demo')).body.match.seq
  const live = open(seq)
  t.after(() => live.socket.terminate())
  const packets = await live.wait(events => events.some(event => event.type === 'commentary' && event.seq === seq+1))
  const ball = packets.findIndex(event => event.type === 'ball' && event.seq === seq+1)
  const line = packets.findIndex(event => event.type === 'commentary' && event.seq === seq+1)
  assert.ok(ball >= 0 && line > ball)
  const response = await request('/api/matches/demo/ask',{ token:result.body.token,body:{ question:'What is the population of Antarctica?' } })
  assert.equal(response.status,200)
  assert.match(response.body.answer,/does not contain enough information/)
})

test('configured administrator can view controls and persist a manual delivery',{
  skip:!origin || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD,timeout:20000,
},async () => {
  const login = await request('/api/auth/login',{ body:{ email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD } })
  assert.equal(login.status,200)
  assert.equal(login.body.user.role,'admin')
  const token = login.body.token
  assert.equal((await request('/api/admin',{ token })).status,200)
  const delivery = await request('/api/matches/demo/simulate',{ token,body:{} })
  assert.equal(delivery.status,201)
  const stored = await request(`/api/matches/demo/balls?since=${delivery.body.seq-1}`)
  assert.deepEqual(stored.body.balls[0],delivery.body)
})
