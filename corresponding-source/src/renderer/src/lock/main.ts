import type { LockInfo } from '@core/dataProtection'

const find = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!

function start(info: LockInfo): void {
  const root = document.documentElement, form = find<HTMLFormElement>('form'), input = find<HTMLInputElement>('input')
  const go = find<HTMLButtonElement>('#go'), other = find<HTMLButtonElement>('#other'), wrong = find('#wrong')
  root.lang = info.language
  root.dir = info.rtl ? 'rtl' : 'ltr'
  root.classList.toggle('dark', info.dark)
  for (const [name, colour] of Object.entries(info.colors ?? {})) root.style.setProperty(`--${name === 'onAccent' ? 'on' : name}`, colour as string)
  let kind: 'password' | 'code' = info.reason === 'password' ? 'password' : 'code'
  const show = (): void => {
    find('#why').textContent = kind === 'password' ? info.text.askPassword : info.reason === 'windows' ? info.text.askWindows : info.text.askCode
    find('label span').textContent = kind === 'password' ? info.text.password : info.text.code
    input.type = kind === 'password' ? 'password' : 'text'
    input.className = kind === 'code' ? 'code' : ''
    input.dir = 'ltr'
    input.placeholder = kind === 'code' ? 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX' : ''
    input.value = ''
    wrong.textContent = ''
    go.textContent = info.text.unlock
    other.textContent = kind === 'password' ? info.text.useCode : info.text.usePassword
    other.hidden = info.reason !== 'password'
    input.focus()
  }
  find('h1').textContent = info.text.title
  find('#honest').textContent = info.text.honest
  other.onclick = () => { kind = kind === 'password' ? 'code' : 'password'; show() }
  form.onsubmit = (event) => {
    event.preventDefault()
    if (go.disabled || !input.value) return
    go.disabled = true
    go.textContent = info.text.checking
    wrong.textContent = ''
    // Let the button repaint: checking a password is slow on purpose.
    setTimeout(() => void window.api.invoke('lock:open', kind, input.value).catch(() => false).then((opened) => {
      if (opened) return
      go.disabled = false
      go.textContent = info.text.unlock
      wrong.textContent = kind === 'password' ? info.text.wrongPassword : info.text.wrongCode
      input.select()
    }), 30)
  }
  form.hidden = false
  show()
}

void window.api.invoke('lock:info').then(start)
