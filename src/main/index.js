import { app, shell, BrowserWindow, ipcMain, globalShortcut } from 'electron'
import { join }                                               from 'path'
import { electronApp, optimizer, is }                         from '@electron-toolkit/utils'
import { spawn }                                              from "child_process"
import * as fs                                                from 'fs'

/*  FILE PATHS  */
const userDataPath = app.getPath('userData');

const macroExePath = app.isPackaged
  ? join(process.resourcesPath, 'cpp', 'macro_engine.exe')
  : join(app.getAppPath(), 'src', 'cpp', 'macro_engine.exe');
const macrosDir    = join(userDataPath, 'Macros'); // macros folder path
const indexPath    = join(macrosDir, 'index.json');

const iconPath = join(__dirname, '../../resources/Recurr-icon.png');
const preloadPath = join(__dirname, '../preload/index.js');
/****************/

/* CONSTANTS */
const DEFAULTS = { keybind: '', delayMs: 3000, runs: 1, favorite: false };
const LIMITS   = { maxDelayMs: 3600000, maxRuns: 100000 };
const RESERVED_KEYBINDS = [];   // force stop

const MODIFIERS  = new Set(['Ctrl', 'Alt', 'Shift', 'Super']);
const NAMED_KEYS = new Set(['Space','Enter','Tab','Backspace','Delete','Insert',
                            'Home','End','PageUp','PageDown','Up','Down','Left','Right']);

/****************/


let hwProcess   = null;
let buffer      = '';
let mainWindow  = null;
let recordingId = null;
let isPlaying   = false;
let playingId   = null



// log information
const logPath = join(app.getPath('userData'), 'recurr.log');
function log(...args) {
    const line = `[${new Date().toISOString()}] ${args.join(' ')}\n`;
    console.log(line.trim());
    try { fs.appendFileSync(logPath, line); } catch {}
}


/***********************************************
 * Hardware Process
***********************************************/

function startHardwareProcess()
{
    log('Starting engine at', macroExePath, 'exists:', fs.existsSync(macroExePath));
    hwProcess = spawn(macroExePath);

    hwProcess.stdout.on('data', (chunk) => {
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop(); // hold incomplete line

        for (const line of lines)
        {
            if (line.trim()) handleResponse(JSON.parse(line));
        }
    });

    hwProcess.stderr.on('data', (chunk) => {
        console.error('[C++]', chunk.toString());
    });

    hwProcess.on('close', () => {
        console.log('Hardware process exited');
        hwProcess = null;
        recordingId = null;
    });

    hwProcess.on('error', (error) => {
        log('Failed to start hardware process:', error.message);
        console.error('Failed to start hardware process:', error);
    });

    console.log('Hardware process started');
}


function sendCommand(cmd)
{
    if (!hwProcess)
    {
        console.error('Hardware process not running');
        return;
    }

    hwProcess.stdin.write(JSON.stringify(cmd) + '\n');
}


function handleResponse(msg)
{
    if (msg.status === 'recording')
    {
        console.log('Recording started');
        mainWindow.webContents.send('recordingStarted');
    }
    else if (msg.status === 'stopped')
    {
        console.log('Recording stopped, events:', msg.events?.length);

        if (recordingId !== null)
            saveEvents(recordingId, msg.events);
        else
            console.error('Recording stopped with no target macro');

        recordingId = null;
    }
    else if (msg.status === 'playback')
    {
        console.log('Playback complete');
        resetPlayback();
    }
    else if (msg.error)
    {
        console.error('Hardware error:', msg.error);
        mainWindow.webContents.send('error', msg.error);
    }
}


/***********************************************
 * Macro Indexing
***********************************************/

function readIndex()
{
    if (!fs.existsSync(indexPath))
        return [];

    return JSON.parse(fs.readFileSync(indexPath, 'utf-8')).map(withDefaults);
}


function writeIndex(index)
{
    fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));

    if (mainWindow && !mainWindow.isDestroyed())
        mainWindow.webContents.send('macrosUpdated', index);
}


function getNextId()
{
    const index = readIndex();
    return index.length === 0 ? 1 : Math.max(...index.map(macro => macro.id)) + 1;
}


function saveMacro(events)
{
    if (!fs.existsSync(macrosDir))
        fs.mkdirSync(macrosDir, { recursive: true });

    const id   = getNextId();
    const name = `Macro ${id}`;

    // save events file
    fs.writeFileSync(join(macrosDir, `${id}.json`), JSON.stringify(events, null, 2));

    // update index (this also notifies the renderer)
    writeIndex([...readIndex(), withDefaults({ id, name })]);

    console.log(`Macro ${id} saved`);
    return {id, name}
}


function saveEvents(id, events)
{
    const filePath = join(macrosDir, `${id}.json`);

    if (!fs.existsSync(filePath))
    {
        console.error(`Macro ${id} doesn't exist, discarding recording`);
        return;
    }

    fs.writeFileSync(filePath, JSON.stringify(events, null, 2));

    if (mainWindow && !mainWindow.isDestroyed())
        mainWindow.webContents.send('macroEventsUpdated', { id, events });
}


function resetPlayback()
{
    isPlaying = false;
    playingId = null;
    mainWindow?.webContents.send('playbackDone');
}


/***********************************************
 * Keybinds
***********************************************/

function isValidKeybind(str)
{
    if (typeof str !== 'string' || !str) return false;

    const parts = str.split('+');
    const key   = parts.pop();
    const mods  = parts;

    if (new Set(mods).size !== mods.length)  return false;   // repeated modifier
    if (!mods.every(m => MODIFIERS.has(m)))  return false;

    const isFKey = /^F([1-9]|1\d|2[0-4])$/.test(key);
    const isKey  = isFKey || /^[A-Z0-9]$/.test(key) || NAMED_KEYS.has(key);

    if (!isKey) return false;
    if (!isFKey && mods.length === 0) return false;   // plain keys would be hijacked system-wide
    return true;
}


const sameKeybind = (a, b) => a.toLowerCase() === b.toLowerCase();
const reject = (field, code, message) => ({ valid: false, field, code, message });


// fills in missing fields and replaces invalid ones, so nothing downstream sees bad data
function withDefaults(m)
{
    const keybind  = isValidKeybind(m.keybind) ? m.keybind : DEFAULTS.keybind;
    const favorite = m.favorite === true;

    const delayMs  = Number.isInteger(m.delayMs) && m.delayMs >= 0 && m.delayMs <= LIMITS.maxDelayMs
        ? m.delayMs : DEFAULTS.delayMs;

    let runs = Number.isInteger(m.runs) && (m.runs === -1 || (m.runs >= 1 && m.runs <= LIMITS.maxRuns))
        ? m.runs : DEFAULTS.runs;

    if (runs === -1 && !keybind) runs = DEFAULTS.runs;   // hand-edited file can't create an unstoppable macro

    return { ...m, keybind, delayMs, runs, favorite  };
}


function registerHotkeys(index)
{
    globalShortcut.unregisterAll(); // start clean every time

    if (recordingId !== null) return;

    for (const macro of index)
    {
        if (!macro.keybind) continue;

        const registered = globalShortcut.register(macro.keybind, () => {
            if (isPlaying && playingId === macro.id) 
                stopPlayback();   // same key again = stop
            else if (!isPlaying)
                startPlayback(macro.id);
        });

        if (!registered)
            log(`Could not register ${macro.keybind} for macro ${macro.id}`);
    }
}


function validateSettingsPatch(id, patch, index)
{
    const current = index.find(macro => macro.id === id);
    if (!current)
        return reject(null, 'MACRO_NOT_FOUND', 'Macro not found.');

    const clean = {};

    if ('delayMs' in patch)
    {
        const delayMs = patch.delayMs;
        if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > LIMITS.maxDelayMs)
            return reject('delayMs', 'DELAY_OUT_OF_RANGE', 'Delay must be between 0 and 1 hour.');

        clean.delayMs = delayMs;
    }

    if ('runs' in patch)
    {
        const runs       = patch.runs;
        const isInfinite = runs === -1;
        const isInRange  = runs >= 1 && runs <= LIMITS.maxRuns;

        if (!Number.isInteger(runs) || !(isInfinite || isInRange))
            return reject('runs', 'RUNS_OUT_OF_RANGE', `Runs must be Infinite or 1 to ${LIMITS.maxRuns}.`);

        clean.runs = runs;
    }

    if ('keybind' in patch)
    {
        const keybind = patch.keybind;

        if (recordingId !== null)
            return reject('keybind', 'KEYBIND_LOCKED_RECORDING', 'Keybinds can’t be changed while recording.');

        if (keybind !== '')
        {
            if (!isValidKeybind(keybind))
                return reject('keybind', 'KEYBIND_INVALID', 'Use a modifier plus a key (for example Ctrl+Shift+K), or an F-key.');

            if (RESERVED_KEYBINDS.some(reserved => sameKeybind(reserved, keybind)))
                return reject('keybind', 'KEYBIND_RESERVED', 'That keybind is reserved.');

            const takenByOther = index.some(macro =>
                macro.id !== id && macro.keybind && sameKeybind(macro.keybind, keybind));

            if (takenByOther)
                return reject('keybind', 'KEYBIND_IN_USE', 'Another macro already uses that keybind.');
        }

        clean.keybind = keybind;
    }

    // relationship rule: infinite needs a stopping keybind, checked on the merged result
    const merged = { ...current, ...clean };

    if (merged.runs === -1 && !merged.keybind)
        return reject('keybind' in patch ? 'keybind' : 'runs',
                      'INFINITE_NEEDS_KEYBIND',
                      'Infinite runs need a keybind to stop the macro.');

    return { valid: true, clean };
}



/***********************************************
 * Window
***********************************************/

function createWindow() {
   mainWindow = new BrowserWindow({
    show: false,
    autoHideMenuBar: true,
    icon: iconPath,
    webPreferences: {
      preload: preloadPath,
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  //mainWindow.webContents.openDevTools()

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}



/***********************************************
 * App
***********************************************/

app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Log user data path
  console.log("User data path:", app.getPath('userData'));

  // Default open or close DevTools by F12 in development
  app.on('browser-window-created', (_, window) => { optimizer.watchWindowShortcuts(window) })

  startHardwareProcess();

  createWindow()

  app.on('activate', function () { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})


app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') 
    {
        shutdownHardwareProcess()
        app.quit();
    }
})


// Clean up the process when the app quits
app.on('before-quit', () => { shutdownHardwareProcess() })
app.on('will-quit', () => globalShortcut.unregisterAll())

function shutdownHardwareProcess()
{
    console.log('shutdownHardwareProcess called, hwProcess:', hwProcess?.pid ?? 'null');

    if (!hwProcess) return;

    sendCommand({ cmd: 'exit' });
    
    const proc = hwProcess;
    hwProcess = null;

    setTimeout(() => {
        if (!proc.killed)
        {
            console.log('Force killing hardware process');
            proc.kill();
        }
    }, 1000);
}


/***********************************************
 * IPC Handlers
***********************************************/

ipcMain.on('startRecording', (_, id) => {
    if (isPlaying || recordingId !== null) return;

    console.log("ipcMain: startRecording, id:", id);
    recordingId = Number(id);
    sendCommand({ cmd: 'startRecording' });
});

ipcMain.on('stopRecording', () => {
    console.log("ipcMain: stopRecording");
    sendCommand({ cmd: 'stopRecording' });
});


ipcMain.on('runMacro',      (_, id) => startPlayback(Number(id)));
ipcMain.on('stopPlayback',  ()      => stopPlayback());


// load sidebar list
ipcMain.handle('getMacroIndex', () => readIndex())


// load events for a specific macro
ipcMain.handle('getMacroEvents', (_, id) => {
    console.log("Retrieving Macro Events ID: ", id);

    const filePath = join(macrosDir, `${id}.json`)
    if (!fs.existsSync(filePath)) 
        return []

    return JSON.parse(fs.readFileSync(filePath, 'utf-8'))
})


// create a new macro item
ipcMain.handle('addMacro', () => {
    console.log("ipcMain: addMacro");
    return saveMacro([]);
});


// delete a macro
ipcMain.handle('deleteMacro', (_, id) => {
    id = Number(id);
    const target = readIndex().find(macro => macro.id === id);

    if (target?.favorite)
        return { deleted: false, code: 'MACRO_FAVORITE', message: 'Remove the favorite before deleting this macro.' };

    if (id === playingId || id === recordingId)
        return { deleted: false, code: 'MACRO_BUSY', message: 'Stop the macro before deleting it.' };

    console.log("Deleting Macro ID: ", id);

    writeIndex(readIndex().filter(macro => macro.id !== id));

    const filePath = join(macrosDir, `${id}.json`);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    return { deleted: true };
})


ipcMain.handle('renameMacro', (_, id, name) => {
    id   = Number(id);
    name = String(name).trim();

    console.log("ipcMain: renameMacro", id, name);

    if (!name) return false;

    writeIndex(readIndex().map(m => m.id === id ? { ...m, name } : m));
    return true;
})


ipcMain.handle('updateMacroSettings', (_, id, patch) => {
    id = Number(id);
    const index = readIndex();
    const check = validateSettingsPatch(id, patch ?? {}, index);

    if (!check.valid)
        return { saved: false, field: check.field, code: check.code, message: check.message };

    writeIndex(index.map(m => m.id === id ? { ...m, ...check.clean } : m));

    const { keybind, delayMs, runs } = { ...index.find(m => m.id === id), ...check.clean };
    return { saved: true, settings: { keybind, delayMs, runs } };
});


ipcMain.handle('toggleFavorite', (_, id) => {
    id = Number(id);

    const index = readIndex();
    const macro = index.find(entry => entry.id === id);

    if (!macro)
        return { saved: false, code: 'MACRO_NOT_FOUND', message: 'Macro not found.' };

    const favorite = !macro.favorite;
    writeIndex(index.map(entry => entry.id === id ? { ...entry, favorite } : entry));

    return { saved: true, favorite };
});



/***********************************************
 * Helper Functions
***********************************************/


function startPlayback(id)
{
    if (isPlaying || recordingId !== null) return;   // one thing at a time
    if (!hwProcess) return;

    const macro = readIndex().find(entry => entry.id === id);
    if (!macro) return;

    isPlaying = true;
    playingId = id;
    mainWindow?.webContents.send('playbackStarted', { id });

    sendCommand({
        cmd:     'playback',
        file:    join(macrosDir, `${id}.json`),
        delayMs: macro.delayMs,
        runs:    macro.runs
    });
}


function stopPlayback()
{
    if (isPlaying) sendCommand({ cmd: 'stopPlayback' });
}