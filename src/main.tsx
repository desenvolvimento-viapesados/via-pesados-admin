import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/* Publicação nova enquanto a página estava aberta (ou no meio da troca): o pedaço
   da tela que mudou de nome falha ao carregar e o navegador pode guardar a falha.
   Busca de novo sem o guardado e recarrega uma vez — nunca tela em branco. */
window.addEventListener('vite:preloadError', async (ev) => {
  ev.preventDefault()
  if (sessionStorage.getItem('recarregou-versao')) return
  sessionStorage.setItem('recarregou-versao', '1')
  const msg = String((ev as unknown as { payload?: Error }).payload?.message ?? '')
  const url = msg.match(/https?:\/\/\S+\.js/)?.[0]
  if (url) await fetch(url, { cache: 'reload' }).catch(() => null)
  location.reload()
})
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('recarregou-versao'), 10_000))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
