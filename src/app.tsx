import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity,ArrowRight,Bell,BellRing,CalendarDays,ChevronRight,Clock3,LayoutDashboard,LogOut,Menu,Radio,Shield,Sparkles,Trophy,UserRound,X } from 'lucide-react'
import { Link,NavLink,Navigate,Route,Routes,useLocation } from 'react-router-dom'
import { api,useSession,type Leader,type Match,type Prediction } from './api'
import { useLive } from './live'
import { Admin,Assistant,AuthForm,ChatPanel,Leaderboard,Predictions,Profile,Stats } from './features'
import { BallMarker,Commentary,ErrorBox,Fixtures, PredictPreview,Scorecard,SectionTitle,Team } from './ui'

const menus = [
  { path:'/',label:'Match centre',icon:Radio },
  { path:'/app/fixtures',label:'Fixtures',icon:CalendarDays },
  { path:'/app/predictions',label:'Predictions',icon:Activity },
  { path:'/app/leaderboard',label:'Leaderboard',icon:Trophy },
  { path:'/app/assistant',label:'Ask the Match',icon:Sparkles },
]
function Header() {
  const [opened,setOpened] = useState(false)
  const { session,set } = useSession()
  const close = () => setOpened(false)
  return <header className="header">
    <div className="header-inner">
      <Link className="brand" to="/" onClick={close}><span><Activity size={22} strokeWidth={2.7}/></span><b>Krikbuzz<span>Live</span></b></Link>
      <button className="button outline mobile-menu" type="button" aria-label={opened ? 'Close navigation' : 'Open navigation'} aria-expanded={opened} onClick={() => setOpened(!opened)}>
        {opened ? <X size={20}/> : <Menu size={20}/>}
      </button>
      <div className={`navigation ${opened ? 'open' : ''}`}>
        <nav aria-label="Main navigation">{menus.map(({ path,label,icon:Icon }) => <NavLink key={path} end={path === '/'} to={path} onClick={close}><Icon size={15}/>{label}</NavLink>)}</nav>
        <div className="account">
          {session ? <>
            <NavLink to="/app/dashboard" onClick={close} aria-label="Dashboard" title="Dashboard"><LayoutDashboard size={18}/></NavLink>
            {session.user.role === 'admin' && <NavLink to="/app/admin" onClick={close} aria-label="Administration" title="Administration"><Shield size={18}/></NavLink>}
            <NavLink to="/app/profile" onClick={close} aria-label="My profile" title="My profile"><UserRound size={18}/></NavLink>
            <button className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => { set(null);close() }}><LogOut size={18}/></button>
          </> : <>
            <Link className="signin" to="/app/login" onClick={close}>Sign in</Link>
            <Link className="button primary" to="/app/signup" onClick={close}>Sign up <ArrowRight size={15}/></Link>
          </>}
        </div>
      </div>
    </div>
  </header>
}
function MarketBar({ matches }:{ matches:Match[] }) {
  const upcoming = matches.filter(match => match.status === 'upcoming')
  return <div className="match-strip"><div className="match-strip-inner">
    <Link to="/" className="strip-main"><span className="pulse"/><span>LIVE NOW</span><Team id="ind" small/><b>IND vs AUS</b></Link>
    {upcoming.map(match => <Link key={match.id} to="/app/fixtures"><Clock3 size={14}/><span>UPCOMING</span><b>{match.team1Id.toUpperCase()} vs {match.team2Id.toUpperCase()}</b></Link>)}
  </div></div>
}
function Footer() {
  return <footer className="footer"><Link className="brand" to="/"><span><Activity size={19}/></span><b>Krikbuzz<span>Live</span></b></Link>
    <span>Live cricket simulation and fan match centre</span>
    <nav aria-label="Footer"><Link to="/app/fixtures">Fixtures</Link><Link to="/app/leaderboard">Leaderboard</Link><Link to="/app/assistant">Ask the Match</Link></nav>
  </footer>
}
function Performance() {
  const session = useSession(state => state.session)
  const picks = useQuery({ queryKey:['picks',session?.user.id],queryFn:() => api<Prediction[]>('/matches/demo/predictions') })
  const board = useQuery({ queryKey:['board'],queryFn:() => api<Leader[]>('/matches/demo/leaderboard') })
  const row = board.data?.find(player => player.id === session?.user.id)
  return <section className="panel page-panel">
    <SectionTitle>My prediction performance</SectionTitle>
    <ErrorBox error={picks.error ?? board.error}/>
    <div className="metric-grid"><div><span>Predictions</span><b>{picks.data?.length ?? '—'}</b></div>
      <div><span>Points</span><b>{board.data ? row?.points ?? 0 : '—'}</b></div><div><span>Rank</span><b>{row ? `#${row.rank}` : '—'}</b></div></div>
    <Link className="text-link" to="/app/predictions">My predictions <ChevronRight size={15}/></Link>
  </section>
}
export function App() {
  const location = useLocation()
  const session = useSession(state => state.session)
  const isHome = location.pathname === '/' || location.pathname === '/app/dashboard'
  const active = isHome || ['/app/predictions','/app/leaderboard','/app/assistant','/app/admin'].includes(location.pathname)
  const matches = useQuery({ queryKey:['matches'],queryFn:() => api<Match[]>('/matches') })
  const live = useLive(active)
  const data = live.centre.data
  const balls = data?.recent ?? []
  const upcoming = matches.data?.filter(match => match.status === 'upcoming') ?? []
  const [tab,setTab] = useState<'commentary'|'stats'>('commentary')
  const [notificationError,setNotificationError] = useState<unknown>(null)
  const isDashboard = location.pathname === '/app/dashboard'
  const displayConnection = data?.match.enabled === false && live.connection === 'Connected' ? 'Simulator paused' : live.connection
  const matchPage = <>
    <div className="page-heading"><div><div className="kicker"><Radio size={15}/> LIVE CRICKET</div>
      <h1>{isDashboard && session ? `Welcome, ${session.user.name.split(' ')[0]}` : 'Match Centre'}</h1>
      <p>Follow every delivery, predict the next over, and join the conversation.</p></div>
      <div className="live-controls"><span className={`connection ${live.connection === 'Connected' ? 'connected' : ''}`} role="status"><i/>{displayConnection}</span>
        <button className="icon-button notify" aria-label={live.watching ? 'Turn off wicket notifications' : 'Turn on wicket notifications'} aria-pressed={live.watching}
          onClick={() => { setNotificationError(null);void live.toggleNotifications().catch(setNotificationError) }}>{live.watching ? <BellRing size={19}/> : <Bell size={19}/>}</button></div>
    </div>
    <ErrorBox error={notificationError}/>
    {live.centre.isPlaceholderData && <p className="notice" role="status">Showing your last saved scorecard. The score may be out of date.</p>}
    <div className="main-grid">
      <div className="stack">
        <Scorecard data={data} loading={live.centre.isPending} error={live.centre.error}/>
        <div className="panel quick-score">
          <div className="current-players"><div><small>STRIKER</small><b>{data?.score?.striker ?? '—'}</b></div>
            <div><small>NON-STRIKER</small><b>{data?.score?.partner ?? '—'}</b></div>
            <div><small>BOWLER</small><b>{data?.score?.bowler ?? '—'}</b></div></div>
          <div className="last-six"><small>LAST SIX</small><div>{balls.length ? balls.slice(0,6).reverse().map(ball => <BallMarker ball={ball} key={ball.seq}/>) : <span className="muted">Awaiting play</span>}</div></div>
        </div>
        <div className="tabs" aria-label="Match views">
          <button aria-pressed={tab === 'commentary'} onClick={() => setTab('commentary')}><Radio size={15}/> Commentary</button>
          <button aria-pressed={tab === 'stats'} onClick={() => setTab('stats')}><Activity size={15}/> Statistics</button>
        </div>
        {tab === 'commentary' ? <Commentary balls={balls} loading={live.centre.isPending}/> : <Stats balls={balls} summary={data?.summary}/>}
        <Fixtures matches={upcoming} loading={matches.isPending} error={matches.error}/>
      </div>
      <aside className="stack match-aside" aria-label="Fan features">
        {isDashboard && <Performance/>}
        <PredictPreview over={data?.predictionOver?.over}/>
        <Assistant compact/>
        <ChatPanel/>
        <Leaderboard compact/>
      </aside>
    </div>
  </>
  return <><a className="skip" href="#content">Skip to main content</a><Header/><MarketBar matches={matches.data ?? []}/>
    <main id="content" className="container">
      <Routes>
        <Route path="/" element={matchPage}/>
        <Route path="/app/dashboard" element={session ? matchPage : <Navigate to="/app/login" replace/>}/>
        <Route path="/app/fixtures" element={<><div className="page-heading"><div><h1>Fixtures</h1><p>Live and upcoming T20 simulations.</p></div></div>
          <Link to="/" className="panel fixture-link"><Radio size={19}/> India vs Australia <ChevronRight size={17}/></Link>
          <Fixtures matches={upcoming} loading={matches.isPending} error={matches.error}/></>}/>
        <Route path="/app/predictions" element={<><div className="page-heading"><div><h1>Predictions</h1><p>India vs Australia</p></div></div>
          <div className="stack"><ErrorBox error={live.centre.error}/><Predictions centre={data}/></div></>}/>
        <Route path="/app/leaderboard" element={<><div className="page-heading"><div><h1>Leaderboard</h1><p>Match rankings from scored over predictions.</p></div></div><Leaderboard/></>}/>
        <Route path="/app/assistant" element={<><div className="page-heading"><div><h1>Match assistant</h1><p>India vs Australia</p></div></div><Assistant/></>}/>
        <Route path="/app/login" element={session ? <Navigate to="/app/dashboard" replace/> : <AuthForm key="login" signup={false}/>}/>
        <Route path="/app/signup" element={session ? <Navigate to="/app/dashboard" replace/> : <AuthForm key="signup" signup/>}/>
        <Route path="/app/profile" element={session ? <Profile/> : <Navigate to="/app/login" replace/>}/>
        <Route path="/app/admin" element={session?.user.role === 'admin' ? <Admin balls={balls}/> : <Navigate to="/app/login" replace/>}/>
        <Route path="*" element={<section className="panel page-panel"><h1>Page not found</h1><Link className="button primary" to="/">Match Centre</Link></section>}/>
      </Routes>
    </main><Footer/></>
}
