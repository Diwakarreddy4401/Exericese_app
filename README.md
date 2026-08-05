# 💪 PulsePlan — Workout Planner

A fully **offline-first** workout planning and tracking web app built with React, Vite, and IndexedDB. All data lives on your device — no account, no server, no cloud required. Also deployable as a native Android / iOS app via Capacitor.

---

## ✨ Features

### 🏠 Dashboard
- Quick-start buttons to jump into any plan
- Summary of recent workout activity
- At-a-glance overview of your fitness routine

### 📚 Exercise Library
- Create reusable exercises with name, difficulty, target muscle, sets/reps/duration, rest time, calories, tags, and an optional offline image
- Search and filter by name, muscle, or difficulty
- Edit or archive exercises at any time
- Favorite exercises for quick access

### 🗂 Plans
- Build structured workout plans with a name, description, estimated time, and difficulty level
- Drag-and-drop exercise ordering inside each plan
- Customize sets, reps, duration, rest, weight, and notes per exercise slot
- Cover image support

### 🏋️ Workout Player
- Full-screen immersive workout mode
- **Circular SVG countdown timer** for timed exercises and rest periods
- **Voice coaching** via the Web Speech API — announces exercises, rest periods, and counts down the final 5 seconds (5 · 4 · 3 · 2 · 1)
- Selectable coach voice from all system/browser voices
- Pause / Resume at any time
- Skip exercise or skip rest
- Screen wake-lock to prevent display sleep during workouts
- Auto-saves session on completion

### 📋 Workout History
- Full log of every completed session
- Duration, calories burned, completion %, and exercise breakdown per session

### ⚙️ Settings
- **Theme**: Light / Dark mode
- **Accent color**: 16 curated colours (Teal, Violet, Blue, Sky, Cyan, Emerald, Lime, Gold, Amber, Orange, Red, Rose, Pink, Fuchsia, Indigo, Slate) plus a custom HSL input
- **Coach Voice**: Picker showing all English voices first (✓ = offline, ☁ = online), then other languages
- **Units**: Metric / Imperial
- **Keep screen awake** toggle (Wake Lock API)
- **Export / Import** full database as JSON
- **Reset** all local data

---

## 🛠 Tech Stack

| Layer | Library |
|---|---|
| UI Framework | React 19 |
| Build Tool | Vite 6 |
| Routing | React Router DOM 7 |
| Local Database | Dexie (IndexedDB wrapper) |
| Reactive DB queries | dexie-react-hooks |
| State Management | Zustand |
| Forms | React Hook Form |
| Animations | Framer Motion |
| Drag & Drop | @hello-pangea/dnd |
| Styling | Tailwind CSS 3 |
| Icons | Lucide React |
| Toasts | React Hot Toast |
| Date Utilities | Day.js |
| PWA | vite-plugin-pwa |
| Mobile (Android/iOS) | Capacitor 7 |

---

## 🚀 Getting Started

### Prerequisites
- Node.js >= 18
- npm >= 9

### Install & Run

```bash
# Install dependencies
npm install

# Start the development server
npm run dev
```

Open http://localhost:5173 in your browser.

### Production Build

```bash
npm run build
npm run preview
```

---

## 📱 Mobile (Android / iOS via Capacitor)

```bash
# Build the web app first
npm run build

# Sync with the native Android project
npx cap sync android

# Open in Android Studio
npx cap open android
```

The Capacitor app ID is `com.workoutPlanner001.app`.

npm run build
npx cap sync
cd android
./gradlew assembleDebug

---

## 📁 Project Structure

```
src/
├── components/             # Shared UI components (Badge, Button, Card, Form, etc.)
├── lib/
│   ├── db.ts               # Dexie database schema, types & helper functions
│   └── utils.ts            # Utility functions (formatSeconds, cn, fileToBlob, ...)
├── pages/
│   ├── dashboard.tsx       # Home / quick-start
│   ├── exercise-library.tsx  # Exercise CRUD
│   ├── plan-editor.tsx     # Plan builder with drag-and-drop
│   ├── plans.tsx           # Plans list
│   ├── workout-player.tsx  # Live workout with circular timer & voice
│   ├── workout-history.tsx # Session history
│   └── settings.tsx        # App preferences & data controls
├── store/
│   └── app-store.ts        # Zustand store for settings
├── App.tsx                 # Root layout, routes, bottom nav
└── main.tsx                # Entry point
```

---

## 🎨 Theming

Accent colors are applied as CSS custom properties (`--primary`, `--ring`) via HSL values.
To change the accent at runtime, update the value in **Settings → Accent** or type a custom HSL string (e.g. `220 90% 56%`).

Dark mode is toggled by adding/removing the `dark` class on `<html>`.

---

## 🗄 Data & Privacy

- **All data is stored locally** in IndexedDB via Dexie — nothing leaves your device.
- Use **Settings → Export JSON** to back up your data and **Import JSON** to restore it on another device.
- **Reset App** wipes all local data permanently.

---

## 📄 License

MIT
