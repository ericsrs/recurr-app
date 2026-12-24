import { useState, useEffect } from 'react'

// Components
import MacroItem from '../components/MacroItem.jsx'
import MacroSettings from '../components/MacroSettings.jsx'

// Styles
import '../styles/MacrosPage.css'


export default function MacrosPage({ }) {
  const [macros,        setMacros]         = useState([])
  const [selectedId,    setSelectedId]     = useState(null)
  const [selectedMacro, setSelectedMacro]  = useState(null)
  const [recording,     setRecordingState] = useState(false)
  const [searchQuery,   setSearchQuery]    = useState('')
  const [playing,       setPlaying]        = useState(false)

  // Windows vk codes to readable word
  const vkMap = {
    0:'Mouse Movement', 1:'Left click', 2:'Right click', 4:'Middle click', 
    8:'Backspace', 9:'Tab', 13:'Enter', 16:'Shift', 17:'Ctrl', 18:'Alt',
    20:'Caps lock', 27:'Esc', 32:'Space', 37:'←', 38:'↑', 39:'→', 40:'↓',
    48:'0',49:'1',50:'2',51:'3',52:'4',53:'5',54:'6',55:'7',56:'8',57:'9',
    65:'A',66:'B',67:'C',68:'D',69:'E',70:'F',71:'G',72:'H',73:'I',74:'J',
    75:'K',76:'L',77:'M',78:'N',79:'O',80:'P',81:'Q',82:'R',83:'S',84:'T',
    85:'U',86:'V',87:'W',88:'X',89:'Y',90:'Z', 160:'Shift', 164:'Alt', 220:'Backslash'
  }
  const keyName = (vk) => vkMap[vk] ?? `VK${vk}`;


  const handleStartRecording = (id) => {
    console.log("[MacrosPage.jsx] handleStartRecording called")
    if (selectedId == null) 
    {
      console.log("NULL id selected, returning...")
      return
    }
    window.api.startRecording(id)
    setRecordingState(true);
  }


  const handleStopRecording = () => {
    console.log("[MacrosPage.jsx] handleStopRecording called")
    window.api.stopRecording()
    setRecordingState(false);
  }


  const handleDeleteMacro = async (id) => {
    if (id == null) return

    console.log("Deleting MacroID: ", id)

    const result = await window.api.deleteMacro(id)

      if (!result.deleted) {
        console.log(result.message)
        return
      }

    setSelectedId(null)
    setSelectedMacro(null)
  }


  const handleSelectMacro = (id) => {
    if (recording) return
    if (id === selectedId) return

    setSelectedId(id)
    window.api.getMacroEvents(id).then(events => {
      setSelectedMacro({ id, events })
    })
  }


  const handleAddMacro = async () => {
    setSearchQuery('')
    const macro = await window.api.addMacro()
    setSelectedId(macro.id)
    setSelectedMacro({ ...macro, events: [] })
  }


  const handleRunMacro = (id) => {
    console.log("[MacrosPage.jsx] handleRunMacro called")
    window.api.runMacro(id)
  }

  const handleRenameMacro = (id, name) => {
    console.log('[MacrosPage.jsx] handleRenameMacro:', id, '->', name)
    window.api.renameMacro(id, name)
  }


  const handleFavoriteMacro = (id) => {
    console.log('[MacrosPage.jsx] handleFavoriteMacro:', id)
    window.api.toggleFavorite(id)
  }


  // load macros from index
  useEffect(() => {
    window.api.getMacroIndex().then(setMacros)    // initial load
    return window.api.onMacrosUpdated(setMacros)  // every later change
  }, [])


  // reload macro events after being recorded
  useEffect(() => {
    return window.api.onMacroEventsUpdated(({ id, events }) => {
      setSelectedMacro(prev => prev && prev.id === id ? { ...prev, events } : prev)
    })
  }, [])

  // 
  useEffect(() => {
    const offStarted = window.api.onPlaybackStarted(() => setPlaying(true))
    const offDone    = window.api.onPlaybackDone(()    => setPlaying(false))
    return () => { offStarted(); offDone() }
  }, [])

  // for searching & filtering
  const visibleMacros = macros.filter(m =>
    m.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  )

  const selected = macros.find(macro => macro.id === selectedId)

  return (
    <div className="mp-page">

      {/* ── Sidebar ── */}
      <aside className="mp-sidebar">
        <div className="mp-sidebar-header">
          <span className="mp-sidebar-title">Macros</span>
          <button className="mp-sidebar-add" onClick={handleAddMacro}>+</button>
        </div>

        {/* ── Search Bar ── */}
        <div className="mp-search">
          <input
            className="mp-search-input"
            type="text"
            placeholder="Search macros…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setSearchQuery('')}
          />
          {searchQuery && (
            <button className="mp-search-clear" onClick={() => setSearchQuery('')} title="Clear search">✕</button>
          )}
        </div>

        <div className="mp-macro-list">
          {macros.length === 0 ? (
            <div className="mp-list-empty">
              <span className="mp-list-empty-text">Click + to add your first macro</span>
              <span className="mp-list-empty-arrow">↑</span>
            </div>
          ) : visibleMacros.length === 0 ? (
            <div className="mp-list-none">No macros match "{searchQuery}"</div>
          ) : (
            visibleMacros.map(macro => (
              <MacroItem
                key={macro.id}
                macro={macro}
                selected={macro.id === selectedId}
                onClick={() => handleSelectMacro(macro.id)}
                onRename={(name) => handleRenameMacro(macro.id, name)}
                onToggleFavorite={() => handleFavoriteMacro(macro.id)}
              />
            ))
          )}
        </div>

        <div className="mp-sidebar-footer">
          <span className="mp-status-dot" />
          
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="mp-main">
        <div className="mp-topbar">
          <div className="mp-topbar-left">
          </div>

            <div className="mp-actions-row">
              {playing ? (
                <button className="mp-btn mp-btn-stop" onClick={() => window.api.stopPlayback()}>Stop macro</button>
              ) : (
                <button className="mp-btn mp-btn-run" disabled={selectedId == null || recording} onClick={() => handleRunMacro(selectedId)}>Run macro</button>
              )}

              <button className="mp-btn mp-btn-record" disabled={selectedId == null || recording || playing} onClick={() => handleStartRecording(selectedId)}>Start recording</button>
              <button className="mp-btn mp-btn-stop"   disabled={!recording} onClick={handleStopRecording}>Stop recording</button>

              <button
                className="mp-btn mp-btn-delete"
                disabled={selectedId == null || recording || playing || selected?.favorite}
                title={selected?.favorite ? 'Unfavorite this macro to delete it' : undefined}
                onClick={() => handleDeleteMacro(selectedId)}
              >
                Delete macro
              </button>
            </div>
        </div>

        {selected && (
          <MacroSettings
            key={selected.id}
            settings={{
              keybind: selected.keybind,
              delayMs: selected.delayMs,
              runs:    selected.runs
            }}
            onChange={(patch) => window.api.updateMacroSettings(selected.id, patch)}
          />
        )}

        <div className="mp-content">
          {selectedMacro == null ? (
            <div className="mp-empty">Select a macro, or click + to create one.</div>
          ) : selectedMacro.events?.length === 0 ? (
            <div className="mp-empty">
              {recording
                ? 'Recording... press keys, then click Stop recording.'
                : 'No events yet. Click Start recording to record your macro!'}
            </div>
          ) : (
            selectedMacro.events.map((event, i) => (
              <div key={i} className={`mp-event-row ${event.keyDown ? 'mp-event-down' : 'mp-event-up'}`}>
                <span className="mp-event-index">{i + 1}</span>
                <span className="mp-event-key">{keyName(event.vkCode)}</span>
                <span className="mp-event-type">{event.keyDown ? '↓ down' : '↑ up'}</span>
                <span className="mp-event-time">{event.timestamp}ms</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}