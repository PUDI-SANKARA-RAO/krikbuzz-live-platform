import React from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient,QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import { App } from './app'
import './style.css'

const query = new QueryClient({ defaultOptions:{ queries:{ staleTime:15000,retry:1 } } })
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={query}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>)
if ('serviceWorker' in navigator && import.meta.env.PROD)
  window.addEventListener('load',() => { void navigator.serviceWorker.register('/sw.js').catch(() => console.warn('Offline support could not start.')) })
