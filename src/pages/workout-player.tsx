import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Check, FastForward, Pause, Play, Plus, SkipForward, X } from "lucide-react";
import toast from "react-hot-toast";
import { db, getPlanWithExercises, type CompletedExercise, type PlanWithExercises } from "@/lib/db";
import { clamp, formatSeconds } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAppStore } from "@/store/app-store";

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
  const numericPlanId = Number(planId);

  const current = plan?.exercises[index];
  const next = plan?.exercises[index + 1];
  const progress = plan?.exercises.length ? Math.round(((index + (mode === "rest" ? 1 : 0)) / plan.exercises.length) * 100) : 0;
  const timedExercise = mode === "exercise" && Boolean(current?.duration);

  function speak(message: string) {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 0.92;
    utterance.pitch = 1;
    window.speechSynthesis.speak(utterance);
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
        setTimeLeft((value) => {
          const total = mode === "rest" ? current?.rest ?? 0 : current?.duration ?? 0;
          // if (total > 20 && value === Math.ceil(total / 2) && !spokenCues.current.has("halfway")) {
          //   spokenCues.current.add("halfway");
          //   speak("Halfway");
          // }
          if (value === 10 && !spokenCues.current.has("ten")) {
            spokenCues.current.add("ten");
            speak("Ten seconds");
          }
          if (value <= 1) {
            window.setTimeout(() => {
              if (mode === "rest") advanceFromRest();
              else completeExercise();
            }, 0);
            return 0;
          }
          return value - 1;
        });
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
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-foreground p-6 text-center text-background">
        <h1 className="text-2xl font-black">This plan is empty</h1>
        <Button onClick={() => navigate(`/plans/${plan.id}`)}>Add Exercises</Button>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-foreground text-background">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col px-5 py-6">
        <div className="mb-6 flex items-center justify-between">
          <button
            type="button"
            aria-label="Exit workout"
            onClick={() => navigate("/plans")}
            className="rounded-md p-2 hover:bg-white/10"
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

        <div className="h-2 overflow-hidden rounded-full bg-white/12">
          <div className="h-full bg-primary transition-all" style={{ width: `${clamp(progress, 4, 100)}%` }} />
        </div>

        <section className="flex flex-1 flex-col justify-center py-8">
          {mode === "rest" ? (
            <div className="space-y-7 text-center">
              <Badge className="bg-accent text-accent-foreground">Rest</Badge>
              <h1 className="text-7xl font-black tabular-nums">{formatSeconds(timeLeft)}</h1>
              <p className="text-lg opacity-80">Next: {next?.exercise?.name ?? "Finish"}</p>
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={advanceFromRest}>
                  <FastForward className="h-4 w-4" />
                  Skip Rest
                </Button>
                <Button variant="outline" className="border-white/20 bg-transparent text-background" onClick={() => setTimeLeft((time) => time + 10)}>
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
                  <span className="rounded-full bg-white/10 px-3 py-1">{current?.sets} sets</span>
                  {current?.reps ? <span className="rounded-full bg-white/10 px-3 py-1">{current.reps} reps</span> : null}
                  {current?.duration ? <span className="rounded-full bg-white/10 px-3 py-1">{current.duration}s</span> : null}
                  {current?.weight ? <span className="rounded-full bg-white/10 px-3 py-1">{current.weight} weight</span> : null}
                </div>
              </div>
              <div className="rounded-lg bg-white/8 p-6 text-center">
                <p className="text-sm font-semibold uppercase opacity-70">{timedExercise ? "Time Left" : "Elapsed"}</p>
                <p className="mt-2 text-7xl font-black tabular-nums">
                  {timedExercise ? formatSeconds(timeLeft) : formatSeconds(elapsed)}
                </p>
              </div>
              {current?.exercise?.instructions && (
                <p className="rounded-lg bg-white/8 p-4 text-sm leading-6 opacity-85">{current.exercise.instructions}</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Button variant="secondary" onClick={completeExercise}>
                  <Check className="h-4 w-4" />
                  Complete
                </Button>
                <Button variant="outline" className="border-white/20 bg-transparent text-background" onClick={skipExercise}>
                  <SkipForward className="h-4 w-4" />
                  Skip
                </Button>
              </div>
            </div>
          )}
        </section>

        <div className="grid grid-cols-3 gap-2 rounded-lg bg-white/8 p-2 text-center text-sm">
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
            className="flex items-center justify-center gap-2 rounded-md bg-white/10 px-3 py-2 font-bold"
          >
            {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {running ? "Pause" : "Resume"}
          </button>
        </div>
      </div>
    </main>
  );
}
