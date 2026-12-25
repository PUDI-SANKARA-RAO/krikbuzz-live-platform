import { useEffect,useRef,useState,type FormEvent } from 'react'
import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query'
import { ArrowRight,ChartNoAxesColumnIncreasing,Lock,MessageCircle,Mic,Send,Smile,Sparkles,Trophy,Volume2 } from 'lucide-react'
import { Link,useNavigate } from 'react-router-dom'
import { Area,AreaChart,ResponsiveContainer,Tooltip,XAxis,YAxis } from 'recharts'
import { api,examples,matchPath,post,useSession,type Ball,type Centre,type Chat,type Leader,type Match,type Prediction,type Session } from './api'
import { mergeChat } from './live'
import { ErrorBox,SectionTitle,Skeleton } from './ui'

export function Assistant({ compact = false }:{ compact?:boolean }) {
  const session = useSession(state => state.session)
  const [question,setQuestion] = useState('')
  const [voiceError,setVoiceError] = useState('')
  const [thread,setThread] = useState<{ question:string;answer:string }[]>([])
  const send = useMutation({
    mutationFn:(value:string) => post<{ answer:string }>(`${matchPath}/ask`,{ question:value }),
    onSuccess:(data,value) => { setThread(old => [...old,{ question:value,answer:data.answer }]);setQuestion('') },
  })
  const ask = (value:string) => { if (session && value.trim().length >= 3 && !send.isPending) send.mutate(value.trim()) }
  const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  const listen = () => {
    setVoiceError('')
    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'
    recognition.onresult = (event:any) => { const value = event.results[0][0].transcript;setQuestion(value);ask(value) }
    recognition.onerror = () => setVoiceError('Voice input failed. You can type your question below.')
    try { recognition.start() } catch { setVoiceError('Voice input could not start.') }
  }
  return <section className={`panel assistant ${compact ? 'compact' : ''}`}>
    <div className="assistant-head"><span className="feature-icon"><Sparkles size={18}/></span><div><h2>Ask the Match</h2><p>Powered by Gemini</p></div></div>
    <p className="muted">Ask about this match’s scores, players or recent overs.</p>
    <div className="suggestions">{examples.slice(0,compact ? 2 : 4).map(example => session
      ? <button key={example} type="button" disabled={send.isPending} onClick={() => { setQuestion(example);ask(example) }}>{example}<ArrowRight size={13}/></button>
      : <Link key={example} to="/app/login">{example}<ArrowRight size={13}/></Link>)}</div>
    {session && <>
      <div aria-live="polite">{thread.map((item,index) => <div className="answer" key={index}><b>{item.question}</b><p>{item.answer}</p>
        {'speechSynthesis' in window && <button className="icon-button" aria-label="Read answer aloud" onClick={() => {
          speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(item.answer))
        }}><Volume2 size={17}/></button>}</div>)}</div>
      <form className="inline-form" onSubmit={event => { event.preventDefault();ask(question) }}>
        <input aria-label="Question" placeholder="Ask a match question..." maxLength={300} value={question} onChange={event => setQuestion(event.target.value)}/>
        {SpeechRecognition && <button type="button" className="icon-button" aria-label="Ask with voice" onClick={listen} disabled={send.isPending}><Mic size={17}/></button>}
        <button className="icon-button send" aria-label="Send question" disabled={send.isPending || question.trim().length < 3}><Send size={17}/></button>
      </form>
      {send.isPending && <p className="muted" role="status">Checking match data…</p>}
      <ErrorBox error={send.error ?? voiceError}/>
    </>}
  </section>
}

export function ChatPanel() {
  const session = useSession(state => state.session)
  const queryClient = useQueryClient()
  const [text,setText] = useState('')
  const scroll = useRef<HTMLDivElement>(null)
  const history = useQuery({ queryKey:['chat'],queryFn:() => api<Chat[]>(`${matchPath}/chat`),refetchInterval:10000 })
  const chat = useMutation({ mutationFn:(text:string) => post<Chat>(`${matchPath}/chat`,{ text }),
    onSuccess:message => {
      queryClient.setQueryData<Chat[]>(['chat'],previous => mergeChat(previous ?? [],message));setText('')
    },
  })
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight },[history.data?.at(-1)?.id])
  return <section className="panel chat-panel">
    <SectionTitle aside={<MessageCircle size={17}/>}>Fan chat</SectionTitle>
    <div className="chat-stream" ref={scroll} role="log" aria-label="Match messages">
      {history.isPending ? <Skeleton/> : !history.data?.length ? <p className="muted">Start the conversation about this match.</p> :
        history.data.map(item => <article key={item.id}><span className="avatar">{item.name[0]}</span><div>
          <div className="chat-by"><b>{item.name}</b><time>{new Date(item.createdAt).toLocaleTimeString(undefined,{ hour:'numeric',minute:'2-digit' })}</time></div>
          <p>{item.text}</p></div></article>)}
    </div>
    <ErrorBox error={history.error ?? chat.error}/>
    {session ? <form className="inline-form" onSubmit={event => { event.preventDefault();if (text.trim()) chat.mutate(text.trim()) }}>
      <input aria-label="Chat message" maxLength={280} value={text} placeholder="Write a message..." onChange={event => setText(event.target.value)}/>
      <button type="button" className="icon-button" aria-label="Add cricket emoji" onClick={() => setText(value => (value+' 🏏').slice(0,280))}><Smile size={17}/></button>
      <button className="icon-button send" aria-label="Send message" disabled={chat.isPending || !text.trim()}><Send size={17}/></button>
    </form> : <Link className="text-link" to="/app/login"><Lock size={13}/> Sign in to chat <ArrowRight size={14}/></Link>}
    {chat.isPending && <small role="status" className="muted">Checking your message…</small>}
  </section>
}

export function Predictions({ centre }:{ centre?:Centre }) {
  const session = useSession(state => state.session)
  const client = useQueryClient()
  const [bucket,setBucket] = useState('')
  const next = centre?.predictionOver
  const history = useQuery({ queryKey:['picks',session?.user.id],enabled:Boolean(session),queryFn:() => api<Prediction[]>(`${matchPath}/predictions`) })
  const submission = useMutation({
    mutationFn:(input:{ innings:number;over:number;bucket:string }) => post(`${matchPath}/predictions`,input),
    onSuccess:() => { setBucket('');void client.invalidateQueries({ queryKey:['picks'] }) },
  })
  const existing = history.data?.find(({ prediction }) => prediction.innings === next?.innings && prediction.overNumber === next?.over)
  return <>
    <section className="panel page-panel">
      <div className="feature-icon"><Trophy size={21}/></div><h2>Predict the next over</h2>
      <p className="muted">Earn 10 points for the right bracket or 3 points for an adjacent bracket.</p>
      {!session ? <Link className="button primary" to="/app/login">Sign in to predict <ArrowRight size={16}/></Link>
        : history.isPending ? <Skeleton/> : !next ? <p className="muted">A new over is not open for predictions yet.</p>
        : existing ? <p className="notice">Your pick for over {next.over} is {existing.prediction.bucket} runs.</p> :
          <form onSubmit={event => { event.preventDefault();submission.mutate({ ...next,bucket }) }}>
            <fieldset><legend>Innings {next.innings} · Over {next.over}</legend>
              <div className="pick-grid">{['0-5','6-10','11+'].map(option => <label key={option} className={bucket === option ? 'selected' : ''}>
                <input type="radio" name="bucket" value={option} checked={bucket === option} onChange={() => setBucket(option)}/><b>{option}</b><small>runs</small>
              </label>)}</div>
            </fieldset>
            <button className="button primary" disabled={!bucket || submission.isPending}>{submission.isPending ? 'Submitting…' : 'Submit prediction'}</button>
          </form>}
      <ErrorBox error={submission.error ?? history.error}/>
    </section>
    {session && <section className="panel page-panel"><SectionTitle>My predictions</SectionTitle>
      {!history.data?.length ? <p className="muted">Your predictions appear here after you submit them.</p> :
        <div className="table-wrap"><table><thead><tr><th>Innings</th><th>Over</th><th>Pick</th><th>Status</th><th>Actual</th><th>Points</th></tr></thead>
          <tbody>{history.data.map(({ prediction:p,result }) => <tr key={p.id}><td>{p.innings}</td><td>{p.overNumber}</td>
            <td>{p.bucket}</td><td>{p.status}</td><td>{result?.actualRuns ?? '—'}</td><td>{result?.awardedPoints ?? '—'}</td></tr>)}</tbody></table></div>}
    </section>}
  </>
}

export function Leaderboard({ compact = false }:{ compact?:boolean }) {
  const board = useQuery({ queryKey:['board'],queryFn:() => api<Leader[]>(`${matchPath}/leaderboard`),refetchInterval:compact ? 20000 : false })
  const rows = compact ? board.data?.slice(0,4) : board.data
  return <section className="panel leaderboard">
    <SectionTitle aside={compact ? <Link to="/app/leaderboard" className="text-link">View all <ArrowRight size={15}/></Link> : <Trophy size={19}/>}>Leaderboard</SectionTitle>
    <ErrorBox error={board.error}/>
    {board.isPending ? <Skeleton/> : !rows?.length ? <div className="empty"><Trophy size={22}/><p>Rankings appear after the first predictions are scored.</p></div> :
      <div className="table-wrap"><table><thead><tr><th>Rank</th><th>Fan</th><th>Points</th>{!compact && <><th>Correct</th><th>Scored</th><th>Accuracy</th></>}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><td>#{row.rank}</td><td>{row.name}</td><td>{row.points}</td>{!compact && <><td>{row.correct}</td><td>{row.total}</td><td>{row.accuracy}%</td></>}</tr>)}</tbody></table></div>}
  </section>
}

export function Stats({ balls,summary }:{ balls:Ball[];summary?:string[]|null }) {
  const innings = balls[0]?.innings
  const points = balls.filter(ball => ball.innings === innings).slice().reverse().map(ball => ({ delivery:`${ball.over-1}.${ball.ball}`,runs:ball.score.runs }))
  return <section className="panel page-panel">
    <SectionTitle aside={<ChartNoAxesColumnIncreasing size={18}/>}>Scoring progression</SectionTitle>
    {points.length ? <div className="chart" role="img" aria-label={`Runs progressed from ${points[0].runs} to ${points.at(-1)?.runs} across ${points.length} recent deliveries.`}>
      <ResponsiveContainer width="100%" height={240}><AreaChart data={points}>
        <XAxis dataKey="delivery" stroke="#8d9aa9"/><YAxis stroke="#8d9aa9" allowDecimals={false}/><Tooltip contentStyle={{ background:'#141c25',borderColor:'#2c3945' }}/>
        <Area dataKey="runs" stroke="#21d68a" fill="#1f5e4a" strokeWidth={2} isAnimationActive={false}/>
      </AreaChart></ResponsiveContainer>
    </div> : <p className="muted">The chart appears after the first ball.</p>}
    {summary && <><h3>Last completed innings</h3><ul className="highlights">{summary.map(line => <li key={line}>{line}</li>)}</ul></>}
  </section>
}

export function AuthForm({ signup }:{ signup:boolean }) {
  const navigate = useNavigate()
  const save = useSession(state => state.set)
  const [validation,setValidation] = useState('')
  const auth = useMutation({ mutationFn:(payload:unknown) => post<Session>(`/auth/${signup ? 'signup' : 'login'}`,payload),
    onSuccess:session => { save(session);navigate('/app/dashboard',{ replace:true }) },
  })
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (signup && values.password !== values.confirm) { setValidation('Passwords do not match.');return }
    setValidation('')
    auth.mutate({ name:values.name,email:values.email,password:values.password })
  }
  return <section className="panel auth-form"><h1>{signup ? 'Create an account' : 'Sign in'}</h1>
    <form onSubmit={submit}>
      {signup && <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={60} required/></label>}
      <label>Email<input name="email" type="email" autoComplete="email" required/></label>
      <label>Password<input name="password" type="password" minLength={10} maxLength={72} autoComplete={signup ? 'new-password' : 'current-password'} required/></label>
      {signup && <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" required/></label>}
      <ErrorBox error={validation || auth.error}/>
      <button className="button primary" disabled={auth.isPending}>{auth.isPending ? 'Please wait…' : signup ? 'Sign up' : 'Sign in'} <ArrowRight size={16}/></button>
    </form>
    <p className="muted">{signup ? 'Already registered?' : 'New to Krikbuzz Live?'} <Link className="text-link" to={signup ? '/app/login' : '/app/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link></p>
  </section>
}

export function Profile() {
  const session = useSession(state => state.session)
  const account = useQuery({ queryKey:['profile',session?.user.id],queryFn:() => api<{ user:Session['user'] }>('/auth/me') })
  return <section className="panel page-panel"><SectionTitle>My profile</SectionTitle><ErrorBox error={account.error}/>
    {account.isPending ? <Skeleton/> : account.data && <dl className="profile"><dt>Name</dt><dd>{account.data.user.name}</dd>
    <dt>Email</dt><dd>{account.data.user.email}</dd><dt>Role</dt><dd>{account.data.user.role}</dd></dl>}
  </section>
}

type AdminData = { matches:Match[];users:number;balls:number;questions:number;status:string;moderation:{ id:number;status:string;createdAt:string }[] }
export function Admin({ balls }:{ balls:Ball[] }) {
  const client = useQueryClient()
  const data = useQuery({ queryKey:['admin'],queryFn:() => api<AdminData>('/admin'),refetchInterval:5000 })
  const control = useMutation({ mutationFn:(enabled:boolean|null) => enabled === null ? post(`${matchPath}/simulate`,{}) :
    api('/admin/simulator',{ method:'PATCH',body:JSON.stringify({ enabled }) }),
    onSuccess:() => { void client.invalidateQueries({ queryKey:['admin'] });void client.invalidateQueries({ queryKey:['centre'] }) },
  })
  const demo = data.data?.matches.find(match => match.id === 'demo')
  return <section className="panel page-panel"><SectionTitle>Administration</SectionTitle>
    <ErrorBox error={data.error ?? control.error}/>
    {data.isPending ? <Skeleton/> : data.data && <>
      <p className="notice">API {data.data.status} · {data.data.users} users · {data.data.balls} deliveries · {data.data.questions} answers</p>
      <h3>Fixtures</h3><ul className="highlights">{data.data.matches.map(match => <li key={match.id}>{match.title} · {match.status}</li>)}</ul>
      <div className="actions">
        <button className="button outline" disabled={!demo || control.isPending} onClick={() => control.mutate(!demo?.enabled)}>{demo?.enabled ? 'Pause simulator' : 'Start simulator'}</button>
        <button className="button primary" disabled={control.isPending} onClick={() => control.mutate(null)}>Generate delivery</button>
      </div>
      {control.isSuccess && <p className="notice" role="status">Simulator command applied.</p>}
      <h3>Recent delivery events</h3><ul className="highlights">{balls.slice(0,6).map(ball => <li key={ball.seq}>#{ball.seq} · {ball.bowler} to {ball.batter} · {ball.runs} runs</li>)}</ul>
      <h3>Recent moderation decisions</h3>
      {!data.data.moderation.length ? <p className="muted">No chat decisions yet.</p> : <div className="table-wrap"><table><thead><tr><th>Message</th><th>Decision</th><th>Time</th></tr></thead>
        <tbody>{data.data.moderation.map(row => <tr key={row.id}><td>#{row.id}</td><td>{row.status}</td><td>{new Date(row.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
    </>}
  </section>
}
