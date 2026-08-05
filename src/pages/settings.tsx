import { useEffect, useState } from "react";
import { Download, RotateCcw, Upload } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Label, Select } from "@/components/ui/form";
import { Input } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { exportDatabase, importDatabase, resetDatabase, type ThemeMode, type UnitSystem } from "@/lib/db";
import { useAppStore } from "@/store/app-store";

const accents = [
  { label: "Teal", value: "160 84% 39%" },
  { label: "Violet", value: "263 70% 58%" },
  { label: "Blue", value: "217 91% 60%" },
  { label: "Sky", value: "199 89% 48%" },
  { label: "Cyan", value: "189 94% 43%" },
  { label: "Emerald", value: "152 76% 40%" },
  { label: "Lime", value: "84 85% 38%" },
  { label: "Gold", value: "39 96% 48%" },
  { label: "Amber", value: "27 98% 54%" },
  { label: "Orange", value: "21 90% 52%" },
  { label: "Red", value: "0 72% 51%" },
  { label: "Rose", value: "350 89% 60%" },
  { label: "Pink", value: "330 81% 60%" },
  { label: "Fuchsia", value: "292 84% 61%" },
  { label: "Indigo", value: "239 84% 67%" },
  { label: "Slate", value: "215 25% 45%" },
];

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function Settings() {
  const settings = useAppStore((state) => state.settings);
  const updateSettings = useAppStore((state) => state.updateSettings);
  const hydrateSettings = useAppStore((state) => state.hydrateSettings);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    function loadVoices() {
      const list = window.speechSynthesis.getVoices();
      if (list.length) setVoices(list);
    }
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => { window.speechSynthesis.onvoiceschanged = null; };
  }, []);

  async function handleExport() {
    const json = await exportDatabase();
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `pulseplan-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Export ready");
  }

  async function handleImport(file?: File) {
    if (!file) return;
    if (!window.confirm("Importing replaces the current local database. Continue?")) return;
    const json = await readFile(file);
    await importDatabase(json);
    await hydrateSettings();
    toast.success("Import complete");
  }

  async function handleReset() {
    if (!window.confirm("Reset all exercises, plans, sessions, and settings on this device?")) return;
    await resetDatabase();
    await hydrateSettings();
    toast.success("App reset");
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-black">Settings</h2>
        <p className="text-sm text-muted-foreground">Preferences and local-only data controls.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field>
            <Label>Theme</Label>
            <Select
              value={settings.theme}
              onChange={(event) => void updateSettings({ theme: event.target.value as ThemeMode })}
            >
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </Select>
          </Field>
          <Field>
            <Label>Accent</Label>
            <Select
              value={settings.accentColor}
              onChange={(event) => void updateSettings({ accentColor: event.target.value })}
            >
              {accents.map((accent) => (
                <option key={accent.value} value={accent.value}>
                  {accent.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field className="sm:col-span-2">
            <Label>Custom HSL accent</Label>
            <Input
              value={settings.customAccent ?? settings.accentColor}
              onChange={(event) => void updateSettings({ customAccent: event.target.value, accentColor: event.target.value })}
              placeholder="160 84% 39%"
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Workout Preferences</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Field>
            <Label>Units</Label>
            <Select
              value={settings.units}
              onChange={(event) => void updateSettings({ units: event.target.value as UnitSystem })}
            >
              <option value="metric">Metric</option>
              <option value="imperial">Imperial</option>
            </Select>
          </Field>
          {voices.length > 0 && (
            <Field>
              <Label>Coach Voice</Label>
              <Select
                value={settings.voiceName ?? ""}
                onChange={(event) => void updateSettings({ voiceName: event.target.value || undefined })}
              >
                <option value="">System default</option>
                {voices
                  .filter((v) => v.lang.startsWith("en"))
                  .map((v) => (
                    <option key={v.name} value={v.name}>
                      {v.name}{v.localService ? " ✓" : " ☁"}
                    </option>
                  ))}
                {voices.some((v) => !v.lang.startsWith("en")) && (
                  <>
                    <option disabled>── Other languages ──</option>
                    {voices
                      .filter((v) => !v.lang.startsWith("en"))
                      .map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.lang}){v.localService ? " ✓" : " ☁"}
                        </option>
                      ))}
                  </>
                )}
              </Select>
              <p className="text-xs text-muted-foreground mt-1">✓ = offline local &nbsp; ☁ = requires internet</p>
            </Field>
          )}
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="font-semibold">Keep screen awake</p>
              <p className="text-sm text-muted-foreground">Uses the browser wake lock when available.</p>
            </div>
            <Switch
              label="Keep screen awake"
              checked={settings.keepScreenAwake}
              onCheckedChange={(checked) => void updateSettings({ keepScreenAwake: checked })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Local Data</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" onClick={() => void handleExport()}>
              <Download className="h-4 w-4" />
              Export JSON
            </Button>
            <label className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-semibold transition hover:bg-accent">
              <Upload className="h-4 w-4" />
              Import JSON
              <input
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={(event) => void handleImport(event.target.files?.[0])}
              />
            </label>
          </div>
          <Button variant="destructive" className="w-full" onClick={() => void handleReset()}>
            <RotateCcw className="h-4 w-4" />
            Reset App
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
