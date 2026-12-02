# Recurr

**Record your keystrokes. Repeat them with a click.**

Recurr is a desktop macro app that captures a sequence of keyboard input and replays it on demand, so you can stop retyping the same things over and over. It pairs an Electron + React interface with a C++ layer that handles low-level keyboard input.

> **Status:** Work in progress. Features and the UI are still changing.

<!-- Add a screenshot or GIF here once you have one:
![Recurr screenshot](resources/screenshot.png)
-->

<img width="773" height="489" alt="image" src="https://github.com/user-attachments/assets/511bfca2-2a88-4ca4-a63c-b67bfaa2a0eb" />



## What it does

- **Record** a sequence of keystrokes
- **Replay** the sequence at the click of a button
- **Reuse** macros instead of repeating repetitive typing by hand

## Tech stack

| Area | Tools |
| --- | --- |
| Desktop shell | Electron |
| UI | React 19, React Router, React Pro Sidebar |
| Native input layer | C++ (Windows API) |
| Build tooling | Vite, electron-vite, electron-builder |
| Auto-updates | electron-updater |
| Code quality | ESLint, Prettier |

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) (LTS recommended) and npm
- Recommended editor setup: [VS Code](https://code.visualstudio.com/) with the [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint) and [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode) extensions

### Install

```bash
git clone https://github.com/ericsrs/recurr-app.git
cd recurr-app
npm install
```

### Run in development

```bash
npm run dev
```

### Build an installer

```bash
# Windows (Currently only available on Windows)
npm run build:win
```

Built installers are written to the `dist` folder.

## Project structure

```
recurr-app/
├── src/
│   ├── cpp/     # C++ layer for low-level keyboard input
│   └── ...      # Electron main process, preload script, and React UI
├── resources/   # App icons and static assets
├── build/       # Build configuration assets
└── electron-builder.yml
```

## Roadmap

- [ ] Save and name multiple macros
- [ ] Adjustable playback speed and repeat count
- [ ] Global hotkeys to start, stop, and replay recordings
- [ ] Import and export macros

## Contributing

This is a personal project, but feedback and suggestions are welcome. Feel free to open an issue.

## Author

Built by [Eric Sears](https://github.com/ericsrs).
