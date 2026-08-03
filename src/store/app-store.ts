import { create } from "zustand";
import { db, DEFAULT_SETTINGS, ensureSettings, type Settings } from "@/lib/db";

interface AppStore {
  settings: Settings;
  hydrateSettings: () => Promise<void>;
  updateSettings: (settings: Partial<Omit<Settings, "id">>) => Promise<void>;
}

function applySettings(settings: Settings) {
  document.documentElement.classList.toggle("dark", settings.theme === "dark");
  document.documentElement.style.setProperty("--primary", settings.accentColor);
  document.documentElement.style.setProperty("--ring", settings.accentColor);
}

export const useAppStore = create<AppStore>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  hydrateSettings: async () => {
    const settings = await ensureSettings();
    applySettings(settings);
    set({ settings });
  },
  updateSettings: async (updates) => {
    const next = { ...get().settings, ...updates, id: 1 };
    await db.settings.put(next);
    applySettings(next);
    set({ settings: next });
  }
}));
