import { useState } from 'react'
import '../styles/MacroSettings.css'

const DELAY_PRESETS = [0, 1, 2, 3, 10, 50, 100]
const RUNS_PRESETS  = [1, 2, 3, 10, 50, 100] 
const NAMED_KEYS = {
  ' ': 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete',
  Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right'
}



/* Dropdown of preset integers + a "Custom" option that reveals a number input */
function NumberSelect({ value, onChange, min = 1, allowInfinite = false }) {
  const isInfinite = allowInfinite && value === -1
  const [custom, setCustom] = useState(!isInfinite && !DELAY_PRESETS.includes(value))
  const [draft, setDraft]   = useState(String(value))

  const handleSelect = (e) => {
    const picked = e.target.value

    if (picked === 'custom') {
      setCustom(true)
      setDraft(String(value > 0 ? value : min))
      return
    }

    setCustom(false)
    onChange(Number(picked))
  }

  const commit = () => {
    const number = parseInt(draft, 10)

    if (Number.isNaN(number)) 
    {      
      setDraft(String(value))
      return
    }

    onChange(Math.max(min, number))
  }

  return (
    <div className="ms-number-select">
      <select
        className="ms-select"
        value={custom ? 'custom' : String(value)}
        onChange={handleSelect}
      >
        {allowInfinite && <option value="-1">Infinite</option>}
        {RUNS_PRESETS.map(number => <option key={number} value={number}>{number}</option>)}
        <option value="custom">Custom…</option>
      </select>

      {custom && (
        <input
          className="ms-input"
          type="text"
          inputMode="numeric"
          maxLength={4}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      )}
    </div>
  )
}


function toKeybind(e) {
  let key = null

  if (e.code.startsWith('Key'))              key = e.code.slice(3)    // KeyK   -> K
  else if (e.code.startsWith('Digit'))       key = e.code.slice(5)    // Digit1 -> 1
  else if (/^F\d{1,2}$/.test(e.code))        key = e.code             // F8
  else if (NAMED_KEYS[e.key])                key = NAMED_KEYS[e.key]

  if (!key) return null

  const isFunctionKey = /^F\d+$/.test(key)
  const hasModifier   = e.ctrlKey || e.altKey || e.shiftKey || e.metaKey

  if (!isFunctionKey && !hasModifier) return null

  const parts = []
  if (e.ctrlKey)  parts.push('Ctrl')
  if (e.altKey)   parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  if (e.metaKey)  parts.push('Super')
  parts.push(key)

  return parts.join('+')
}


  /* Click, then press a key combo to set it. Esc cancels. */
  function KeybindInput({ value, onChange }) {
  const [listening, setListening] = useState(false)

  const handleKeyDown = (e) => {
    e.preventDefault()

    if (e.key === 'Escape') { setListening(false); return }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return   // wait for the real key

    const keybind = toKeybind(e)
    if (!keybind) return  // unusable combo: keep listening

    setListening(false)
    onChange(keybind)
  }

  return (
    <div className="ms-keybind">
      <button
        className={`ms-keybind-btn ${listening ? 'ms-keybind-listening' : ''}`}
        onClick={() => setListening(true)}
        onKeyDown={listening ? handleKeyDown : undefined}
        onBlur={() => setListening(false)}
      >
        {listening ? 'Press a key combo…' : value || 'Not set'}
      </button>

      {value && !listening && (
        <button className="ms-clear" onClick={() => onChange('')} title="Clear keybind">✕</button>
      )}
    </div>
  )
}


export default function MacroSettings({ settings, onChange }) {
  const { keybind, delayMs, runs } = settings
  const delaySeconds = Math.round(delayMs / 1000)

  const [open, setOpen]     = useState(true)
  const [errors, setErrors] = useState({})

  // sends one change to main and shows or clears the error under the right field
  const save = async (patch) => {
    const result = await onChange(patch)

    if (result.saved) {
      setErrors({})
    } else {
      setErrors({ [result.field ?? 'general']: result.message })
    }
  }

  return (
    <section className="ms-panel">
      <button className="ms-header" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className={`ms-chevron ${open ? 'ms-chevron-open' : ''}`}>▶</span>
        <span className="ms-title">Settings</span>

        {!open && (
          <span className="ms-summary">
            wait {delaySeconds}s · {runs === -1 ? '∞' : `×${runs}`} · {keybind || 'no keybind'}
          </span>
        )}
      </button>

      <div className={`ms-body ${open ? 'ms-body-open' : ''}`}>
        <div className="ms-body-inner">
          <div className="ms-grid">

            <div className="ms-field">
              <label className="ms-label">Delay before each run <span className="ms-unit">seconds</span></label>
              <NumberSelect
                value={delaySeconds}
                min={0}
                onChange={(seconds) => save({ delayMs: seconds * 1000 })}
              />
              {errors.delayMs && <span className="ms-error">{errors.delayMs}</span>}
            </div>

            <div className="ms-field">
              <label className="ms-label">Runs</label>
              <NumberSelect
                value={runs}
                min={1}
                allowInfinite
                onChange={(count) => save({ runs: count })}
              />
              {errors.runs && <span className="ms-error">{errors.runs}</span>}
            </div>

            <div className="ms-field">
              <label className="ms-label">Start keybind</label>
              <KeybindInput value={keybind} onChange={(value) => save({ keybind: value })} />
              {errors.keybind && <span className="ms-error">{errors.keybind}</span>}
            </div>

          </div>
          {errors.general && <div className="ms-error ms-error-general">{errors.general}</div>}
        </div>
      </div>
    </section>
  )
}