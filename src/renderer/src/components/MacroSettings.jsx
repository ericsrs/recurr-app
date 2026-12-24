import { useState } from 'react'
import '../styles/MacroSettings.css'

const DELAY_PRESETS = [0, 1, 2, 3, 10, 50, 100]
const RUNS_PRESETS  = [1, 2, 3, 10, 50, 100]

// ── Keybinds (disabled for this release) ─────────────────
// const NAMED_KEYS = {
//   ' ': 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete',
//   Insert: 'Insert', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
//   ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right'
// }


/* Dropdown of presets. allowCustom adds a "Custom…" option with a number input. */
function NumberSelect({ value, onChange, presets, min = 1, allowCustom = false /*, allowInfinite = false */ }) {
  // const isInfinite = allowInfinite && value === -1
  const [custom, setCustom] = useState(allowCustom && !presets.includes(value))
  const [draft, setDraft]   = useState(String(value))

  // without a custom box, a stored value that isn't a preset (e.g. from an older build)
  // still needs an option, or the dropdown would show blank
  const options = presets.includes(value) || allowCustom
    ? presets
    : [...presets, value].sort((a, b) => a - b)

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

    if (Number.isNaN(number)) {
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
        {/* {allowInfinite && <option value="-1">Infinite</option>} */}
        {options.map(number => <option key={number} value={number}>{number}</option>)}
        {allowCustom && <option value="custom">Custom…</option>}
      </select>

      {allowCustom && custom && (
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


// ── Keybinds (disabled for this release) ─────────────────
// function toKeybind(e) {
//   let key = null
//
//   if (e.code.startsWith('Key'))              key = e.code.slice(3)
//   else if (e.code.startsWith('Digit'))       key = e.code.slice(5)
//   else if (/^F\d{1,2}$/.test(e.code))        key = e.code
//   else if (NAMED_KEYS[e.key])                key = NAMED_KEYS[e.key]
//
//   if (!key) return null
//
//   const isFunctionKey = /^F\d+$/.test(key)
//   const hasModifier   = e.ctrlKey || e.altKey || e.shiftKey || e.metaKey
//
//   if (!isFunctionKey && !hasModifier) return null
//
//   const parts = []
//   if (e.ctrlKey)  parts.push('Ctrl')
//   if (e.altKey)   parts.push('Alt')
//   if (e.shiftKey) parts.push('Shift')
//   if (e.metaKey)  parts.push('Super')
//   parts.push(key)
//
//   return parts.join('+')
// }
//
// function KeybindInput({ value, onChange }) {
//   const [listening, setListening] = useState(false)
//
//   const handleKeyDown = (e) => {
//     e.preventDefault()
//
//     if (e.key === 'Escape') { setListening(false); return }
//     if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
//
//     const keybind = toKeybind(e)
//     if (!keybind) return
//
//     setListening(false)
//     onChange(keybind)
//   }
//
//   return (
//     <div className="ms-keybind">
//       <button
//         className={`ms-keybind-btn ${listening ? 'ms-keybind-listening' : ''}`}
//         onClick={() => setListening(true)}
//         onKeyDown={listening ? handleKeyDown : undefined}
//         onBlur={() => setListening(false)}
//       >
//         {listening ? 'Press a key combo…' : value || 'Not set'}
//       </button>
//
//       {value && !listening && (
//         <button className="ms-clear" onClick={() => onChange('')} title="Clear keybind">✕</button>
//       )}
//     </div>
//   )
// }


export default function MacroSettings({ settings, onChange }) {
  const { delayMs, runs /*, keybind */ } = settings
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
            wait {delaySeconds}s · ×{runs}
            {/* wait {delaySeconds}s · {runs === -1 ? '∞' : `×${runs}`} · {keybind || 'no keybind'} */}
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
                presets={DELAY_PRESETS}
                min={0}
                allowCustom
                onChange={(seconds) => save({ delayMs: seconds * 1000 })}
              />
              {errors.delayMs && <span className="ms-error">{errors.delayMs}</span>}
            </div>

            <div className="ms-field">
              <label className="ms-label">Runs</label>
              <NumberSelect
                value={runs}
                presets={RUNS_PRESETS}
                min={1}
                // allowInfinite
                onChange={(count) => save({ runs: count })}
              />
              {errors.runs && <span className="ms-error">{errors.runs}</span>}
            </div>

            {/* ── Keybind field (disabled for this release) ──
            <div className="ms-field">
              <label className="ms-label">Start keybind</label>
              <KeybindInput value={keybind} onChange={(value) => save({ keybind: value })} />
              {errors.keybind && <span className="ms-error">{errors.keybind}</span>}
            </div>
            */}

          </div>
          {errors.general && <div className="ms-error ms-error-general">{errors.general}</div>}
        </div>
      </div>
    </section>
  )
}