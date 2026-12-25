import { create } from 'zustand'

export type User = { id:string; name:string; email:string; role:'fan'|'admin' }
export type Session = { token:string; user:User }
let saved: Session | null = null
try { saved = JSON.parse(sessionStorage.getItem('krikbuzz-session') ?? 'null') } catch { sessionStorage.removeItem('krikbuzz-session') }
export const useSession = create<{ session:Session|null; set:(session:Session|null)=>void }>(set => ({
  session:saved,
  set(session) {
    if (session) sessionStorage.setItem('krikbuzz-session',JSON.stringify(session))
    else sessionStorage.removeItem('krikbuzz-session')
    set({ session })
  },
}))
export async function api<T>(path:string, options:RequestInit = {}):Promise<T> {
  const headers = new Headers(options.headers)
  const token = useSession.getState().session?.token
  if (token) headers.set('Authorization',`Bearer ${token}`)
  if (options.body) headers.set('Content-Type','application/json')
  const res = await fetch(`/api${path}`,{ ...options,headers })
  if (!res.headers.get('content-type')?.includes('application/json')) throw new Error('The match server is unavailable. Please try again.')
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && !path.endsWith('/login')) useSession.getState().set(null)
    throw new Error(data.error ?? 'The request failed. Please try again.')
  }
  return data as T
}
export const post = <T>(path:string,body:unknown) => api<T>(path,{ method:'POST',body:JSON.stringify(body) })

export type Match = { id:string; title:string; status:string; venue:string; team1Id:string; team2Id:string; startTime:string; enabled:boolean; seq:number }
export type Score = { innings:number; team:string; runs:number; wickets:number; legalBalls:number; overs:string; runRate:number|null;
  target:number|null; runsNeeded:number|null; requiredRate:number|null; striker:string|null; partner:string|null; bowler:string|null; inningsStatus:string }
export type Ball = { type:'ball';seq:number;innings:number;over:number;ball:number;runs:number;is_wicket:boolean;is_legal:boolean;
  extraType:string|null; batter:string; bowler:string; score:Score; commentary?:string; createdAt:string }
export type Centre = { match:Match;score:Score|null;otherScore:Score|null;recent:Ball[];
  predictionOver:{ innings:number;over:number }|null;summary:string[]|null }
export type Chat = { id:number;name:string;text:string;createdAt:string }
export type Leader = { id:string;name:string;rank:number;points:number;correct:number;total:number;accuracy:number }
export type Prediction = { prediction:{ id:number;innings:number;overNumber:number;bucket:string;status:string;points:number };
  result:{ actualRuns:number;awardedPoints:number }|null }
export const matchPath = '/matches/demo'
export const examples = ['Who is the top scorer?','What is the current run rate?','How many runs are required to win?','What happened in the previous over?']
export const teamNames:Record<string,string> = { ind:'India',aus:'Australia',eng:'England',sa:'South Africa' }
