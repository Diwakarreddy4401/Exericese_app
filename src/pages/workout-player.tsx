import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, FastForward, Pause, Play, Plus, SkipForward, X } from "lucide-react";
import toast from "react-hot-toast";
import { Capacitor } from "@capacitor/core";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { db, getPlanWithExercises, type CompletedExercise, type PlanWithExercises } from "@/lib/db";
import { clamp, formatSeconds } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BlobImage } from "@/components/blob-image";
import { useAppStore } from "@/store/app-store";

const isNative = Capacitor.isNativePlatform();

function CircularTimer({ value, total, countdown }: { value: number; total: number; countdown: boolean }) {
  const size = 200;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const pct = total > 0 ? clamp(value / total, 0, 1) : 0;
  const offset = circumference * (1 - pct);
  const label = value > 0 && value <= 5 ? String(value) : formatSeconds(value);
  return (
    <div className="relative mx-auto flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={countdown ? "text-primary transition-[stroke-dashoffset] duration-1000 ease-linear" : "text-primary transition-[stroke-dashoffset] duration-1000 ease-linear"}
        />
      </svg>
      <span
        className={`absolute text-4xl font-black tabular-nums${countdown && value <= 5 ? " animate-pulse text-primary" : ""}`}
      >
        {label}
      </span>
    </div>
  );
}

type Mode = "exercise" | "rest";

function toCompleted(item: PlanWithExercises["exercises"][number], skipped: boolean): CompletedExercise {
  return {
    planExerciseId: item.id,
    exerciseId: item.exerciseId,
    name: item.exercise?.name ?? "Archived exercise",
    sets: item.sets,
    reps: item.reps,
    duration: item.duration,
    weight: item.weight,
    skipped
  };
}

export function WorkoutPlayer() {
  const { planId } = useParams();
  const navigate = useNavigate();
  const keepScreenAwake = useAppStore((state) => state.settings.keepScreenAwake);
  const voiceName = useAppStore((state) => state.settings.voiceName);
  const [plan, setPlan] = useState<PlanWithExercises>();
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<Mode>("exercise");
  const [running, setRunning] = useState(true);
  const [timeLeft, setTimeLeft] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [completed, setCompleted] = useState<CompletedExercise[]>([]);
  const [skipped, setSkipped] = useState<CompletedExercise[]>([]);
  const [saving, setSaving] = useState(false);
  const finishedRef = useRef(false);
  const spokenCues = useRef(new Set<string>());
  const lastAnnouncement = useRef("");
  const pendingSpeech = useRef<string | null>(null);
  const numericPlanId = Number(planId);

  const current = plan?.exercises[index];
  const next = plan?.exercises[index + 1];
  const progress = plan?.exercises.length ? Math.round(((index + (mode === "rest" ? 1 : 0)) / plan.exercises.length) * 100) : 0;
  const timedExercise = mode === "exercise" && Boolean(current?.duration);

  function speak(message: string) {
    if (isNative) {
      // Android / iOS: use native TTS engine (WebView has no speechSynthesis)
      TextToSpeech.speak({
        text: message,
        lang: "en-US",
        rate: 1.0,
        pitch: 1.0,
        volume: 1.0,
      }).catch((err: unknown) => {
        console.warn("[TTS] native speak error:", err);
      });
    } else {
      // Web browser — use Web Speech API
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message);
      utterance.rate = 0.92;
      utterance.pitch = 1;
      if (voiceName) {
        const voices = window.speechSynthesis.getVoices();
        const match = voices.find((v) => v.name === voiceName);
        if (match) utterance.voice = match;
      }
      window.speechSynthesis.speak(utterance);
    }
  }

  function exerciseName(item?: PlanWithExercises["exercises"][number]) {
    return item?.exercise?.name ?? "exercise";
  }

  function targetCue(item?: PlanWithExercises["exercises"][number]) {
    if (!item) return "";
    const parts = [`${item.sets} sets`];
    if (item.reps) parts.push(`${item.reps} reps`);
    if (item.duration) parts.push(`${item.duration} seconds`);
    if (item.weight) parts.push(`${item.weight} weight`);
    return parts.join(", ");
  }

  useEffect(() => {
    if (!numericPlanId) return;
    void getPlanWithExercises(numericPlanId).then((loaded) => {
      setPlan(loaded);
      setTimeLeft(loaded?.exercises[0]?.duration ?? 0);
    });
  }, [numericPlanId]);

  useEffect(() => {
    spokenCues.current.clear();
    if (!current) return;

    const key = `${mode}-${current.id}-${index}`;
    if (lastAnnouncement.current === key) return;
    lastAnnouncement.current = key;

    if (mode === "exercise") {
      const prefix = index === 0 ? "Workout started. First exercise" : "Next exercise";
      // speak(`${prefix}: ${exerciseName(current)}. ${targetCue(current)}.`);
      speak(`${prefix}: ${exerciseName(current)}.`);
      return;
    }

    const nextName = next ? exerciseName(next) : "workout completed";
    speak(`Rest. ${current.rest} seconds. Next exercise: ${nextName}.`);
  }, [current, index, mode, next]);

  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined;
    if (keepScreenAwake && "wakeLock" in navigator) {
      void (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } })
        .wakeLock?.request("screen")
        .then((nextLock) => {
          lock = nextLock;
        })
        .catch(() => undefined);
    }
    return () => {
      void lock?.release();
    };
  }, [keepScreenAwake]);

  async function saveSession(finalCompleted = completed, finalSkipped = skipped, finalElapsed = elapsed) {
    if (!plan || finishedRef.current) return;
    finishedRef.current = true;
    setSaving(true);
    const caloriesBurned = finalCompleted.reduce((sum, item) => {
      const planItem = plan.exercises.find((exercise) => exercise.id === item.planExerciseId);
      return sum + (planItem?.exercise?.calories ?? 0) * item.sets;
    }, 0);
    const completionPercent = plan.exercises.length
      ? Math.round((finalCompleted.length / plan.exercises.length) * 100)
      : 0;
    speak("Workout completed");
    await db.sessions.add({
      planId: plan.id!,
      planName: plan.name,
      date: new Date().toISOString(),
      duration: finalElapsed,
      caloriesBurned: Math.round(caloriesBurned),
      completedExercises: finalCompleted,
      skippedExercises: finalSkipped,
      completionPercent,
      notes: ""
    });
    toast.success("Workout saved");
    navigate("/history");
  }

  function advanceAfterExercise(nextCompleted: CompletedExercise[]) {
    if (!plan || !current) return;
    if (next && current.rest > 0) {
      setMode("rest");
      setTimeLeft(current.rest);
      return;
    }
    const nextIndex = index + 1;
    if (nextIndex >= plan.exercises.length) {
      void saveSession(nextCompleted, skipped);
      return;
    }
    setIndex(nextIndex);
    setMode("exercise");
    setTimeLeft(plan.exercises[nextIndex]?.duration ?? 0);
  }

  function completeExercise() {
    if (!current || finishedRef.current || mode !== "exercise") return;
    setCompleted((previous) => {
      if (previous.some((item) => item.planExerciseId === current.id)) {
        return previous;
      }
      const nextCompleted = [...previous, toCompleted(current, false)];
      advanceAfterExercise(nextCompleted);
      return nextCompleted;
    });
  }

  function advanceFromRest() {
    if (!plan) return;
    const nextIndex = index + 1;
    if (nextIndex >= plan.exercises.length) {
      void saveSession(completed, skipped);
      return;
    }
    setIndex(nextIndex);
    setMode("exercise");
    setTimeLeft(plan.exercises[nextIndex]?.duration ?? 0);
  }

  function skipExercise() {
    if (!current || !plan || finishedRef.current) return;
    const skippedItem = toCompleted(current, true);
    const nextSkipped = [...skipped, skippedItem];
    setSkipped(nextSkipped);
    const nextIndex = index + 1;
    if (nextIndex >= plan.exercises.length) {
      void saveSession(completed, nextSkipped);
      return;
    }
    setIndex(nextIndex);
    setMode("exercise");
    setTimeLeft(plan.exercises[nextIndex]?.duration ?? 0);
  }

  useEffect(() => {
    if (!running || saving || !plan) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
      if (mode === "rest" || timedExercise) {
        // Determine what to speak BEFORE updating state (state updaters must be pure)
        let speechCue: string | null = null;
        setTimeLeft((value) => {
          const next = value - 1;
          if (value === 11 && !spokenCues.current.has("ten")) {
            spokenCues.current.add("ten");
            speechCue = "Ten seconds";
          }
          if (next <= 5 && next >= 1 && !spokenCues.current.has(`count-${next}`)) {
            spokenCues.current.add(`count-${next}`);
            speechCue = String(next);
          }
          if (value <= 1) {
            window.setTimeout(() => {
              if (mode === "rest") advanceFromRest();
              else completeExercise();
            }, 0);
            return 0;
          }
          return next;
        });
        // Speak AFTER the state updater returns — safe for Capacitor bridge
        if (speechCue) {
          speak(speechCue);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [mode, plan, running, saving, timedExercise]);

  if (!plan) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-foreground p-6 text-background">
        <p className="font-semibold">Loading workout...</p>
      </main>
    );
  }

  if (!plan.exercises.length) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground">
        <h1 className="text-2xl font-black">This plan is empty</h1>
        <Button onClick={() => navigate(`/plans/${plan.id}`)}>Add Exercises</Button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-5 py-6">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            aria-label="Exit workout"
            onClick={() => navigate("/plans")}
            className="rounded-md p-2 hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold text-primary">{plan.name}</p>
            <p className="text-xs opacity-70">
              {index + 1} / {plan.exercises.length}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void saveSession()}>
            Finish
          </Button>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-primary transition-all" style={{ width: `${clamp(progress, 4, 100)}%` }} />
        </div>

        <section className="flex flex-1 flex-col justify-center py-8">
          {mode === "rest" ? (
            <div className="space-y-7 text-center">
              <Badge className="bg-accent text-accent-foreground">Rest</Badge>
              <CircularTimer value={timeLeft} total={current?.rest ?? 0} countdown />
              <p className="text-lg opacity-80">Next: {next?.exercise?.name ?? "Finish"}</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={advanceFromRest}>
                  <FastForward className="h-4 w-4" />
                  Skip Rest
                </Button>
                <Button variant="outline" onClick={() => setTimeLeft((time) => time + 10)}>
                  <Plus className="h-4 w-4" />
                  10s
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-7">
              <div className="space-y-3 text-center">
                <Badge className="bg-primary text-primary-foreground">Exercise</Badge>
                <h1 className="text-4xl font-black leading-tight">{current?.exercise?.name ?? "Archived exercise"}</h1>
                <div className="flex flex-wrap justify-center gap-2 text-sm">
                  <span className="rounded-full bg-muted px-3 py-1">{current?.sets} sets</span>
                  {current?.reps ? <span className="rounded-full bg-muted px-3 py-1">{current.reps} reps</span> : null}
                  {current?.duration ? <span className="rounded-full bg-muted px-3 py-1">{current.duration}s</span> : null}
                  {current?.weight ? <span className="rounded-full bg-muted px-3 py-1">{current.weight} weight</span> : null}
                </div>
              </div>
              {current?.exercise?.imageBlob && (
                <div className="flex justify-center">
                  <BlobImage
                    blob={current.exercise.imageBlob}
                    alt={current.exercise.name}
                    className="h-56 w-full max-w-sm rounded-xl object-cover shadow-lg"
                  />
                </div>
              )}
              <div className="flex justify-center">
                <div className="relative">
                  <CircularTimer
                    value={timedExercise ? timeLeft : elapsed}
                    total={timedExercise ? (current?.duration ?? 0) : (elapsed || 1)}
                    countdown={timedExercise}
                  />
                  <p className="mt-1 text-center text-xs font-semibold uppercase opacity-60">
                    {timedExercise ? "Time Left" : "Elapsed"}
                  </p>
                </div>
              </div>
              {current?.exercise?.instructions && (
                <p className="rounded-lg bg-muted p-4 text-sm leading-6 opacity-85">{current.exercise.instructions}</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={completeExercise}>
                  <Check className="h-4 w-4" />
                  Complete
                </Button>
                <Button variant="outline" onClick={skipExercise}>
                  <SkipForward className="h-4 w-4" />
                  Skip
                </Button>
              </div>
            </div>
          )}
        </section>

        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted p-2 text-center text-sm">
          <div>
            <p className="font-bold">{formatSeconds(elapsed)}</p>
            <p className="text-xs opacity-70">Elapsed</p>
          </div>
          <div>
            <p className="font-bold">{completed.length}</p>
            <p className="text-xs opacity-70">Done</p>
          </div>
          <button
            type="button"
            onClick={() => setRunning((value) => !value)}
            className="flex items-center justify-center gap-2 rounded-md bg-muted px-3 py-2 font-bold hover:bg-muted/80"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "Pause" : "Resume"}
          </button>
        </div>
      </div>
    </main>
  );
}
