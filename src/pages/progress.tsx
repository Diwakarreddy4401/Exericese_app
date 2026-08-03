import { useMemo, useState } from "react";
import dayjs from "dayjs";
import { useForm } from "react-hook-form";
import { useLiveQuery } from "dexie-react-hooks";
import { Award, CalendarDays, Check, CopyPlus, Flame, Shuffle, Trophy } from "lucide-react";
import toast from "react-hot-toast";
import { BlobImage } from "@/components/blob-image";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import {
  db,
  getPlanWithExercises,
  type Difficulty,
  type GoalMetric,
  type GoalPeriod,
  type RecordEntry,
  type TemplateExercise
} from "@/lib/db";
import { cn, fileToBlob, formatSeconds } from "@/lib/utils";
import { useAppStore } from "@/store/app-store";

type Tab = "overview" | "body" | "goals" | "templates" | "reminders" | "records";

type MeasurementForm = {
  date: string;
  weight?: number;
  height?: number;
  bodyFat?: number;
  chest?: number;
  waist?: number;
  hips?: number;
  notes: string;
  photo?: FileList;
};

type GoalForm = {
  title: string;
  period: GoalPeriod;
  metric: GoalMetric;
  target: number;
  dueDate?: string;
};

type ReminderForm = {
  title: string;
  planId?: number;
  time: string;
};

type RecordForm = {
  exerciseId: number;
  date: string;
  weight?: number;
  reps?: number;
  duration?: number;
  notes: string;
};

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "body", label: "Body" },
  { id: "goals", label: "Goals" },
  { id: "templates", label: "Templates" },
  { id: "reminders", label: "Reminders" },
  { id: "records", label: "Records" }
];

const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function calculateBmi(weight?: number, height?: number, units: "metric" | "imperial" = "metric") {
  if (!weight || !height) return undefined;
  if (units === "imperial") return Number(((weight * 703) / (height * height)).toFixed(1));
  return Number((weight / Math.pow(height / 100, 2)).toFixed(1));
}

function periodStart(period: GoalPeriod) {
  if (period === "daily") return dayjs().startOf("day");
  if (period === "weekly") return dayjs().startOf("week");
  return dayjs().startOf("month");
}

function getGoalValue(goal: { period: GoalPeriod; metric: GoalMetric }, sessions: Array<{ date: string; duration: number; caloriesBurned: number }>, latestWeight?: number) {
  if (goal.metric === "weight") return latestWeight ?? 0;
  const from = periodStart(goal.period);
  const scoped = sessions.filter((session) => dayjs(session.date).isAfter(from) || dayjs(session.date).isSame(from));
  if (goal.metric === "workouts") return scoped.length;
  if (goal.metric === "minutes") return Math.round(scoped.reduce((sum, session) => sum + session.duration, 0) / 60);
  return scoped.reduce((sum, session) => sum + session.caloriesBurned, 0);
}

function currentStreak(dates: string[]) {
  const days = Array.from(new Set(dates.map((date) => dayjs(date).format("YYYY-MM-DD")))).sort().reverse();
  let cursor = dayjs().startOf("day");
  let streak = 0;
  if (days[0] && days[0] !== cursor.format("YYYY-MM-DD") && days[0] === cursor.subtract(1, "day").format("YYYY-MM-DD")) {
    cursor = cursor.subtract(1, "day");
  }
  for (const day of days) {
    if (day !== cursor.format("YYYY-MM-DD")) break;
    streak += 1;
    cursor = cursor.subtract(1, "day");
  }
  return streak;
}

export function Progress() {
  const [tab, setTab] = useState<Tab>("overview");
  const [templatePlanId, setTemplatePlanId] = useState("");
  const [randomCount, setRandomCount] = useState(5);
  const [reminderDays, setReminderDays] = useState<number[]>([1, 3, 5]);
  const units = useAppStore((state) => state.settings.units);

  const sessions = useLiveQuery(() => db.sessions.orderBy("date").reverse().toArray(), []);
  const measurements = useLiveQuery(() => db.bodyMeasurements.orderBy("date").reverse().toArray(), []);
  const goals = useLiveQuery(() => db.goals.toArray(), []);
  const plans = useLiveQuery(() => db.workoutPlans.toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.filter((exercise) => !exercise.isArchived).toArray(), []);
  const templates = useLiveQuery(() => db.templates.toArray(), []);
  const reminders = useLiveQuery(() => db.reminders.toArray(), []);
  const records = useLiveQuery(() => db.records.orderBy("date").reverse().toArray(), []);

  const measurementForm = useForm<MeasurementForm>({
    defaultValues: { date: dayjs().format("YYYY-MM-DD"), notes: "" }
  });
  const goalForm = useForm<GoalForm>({
    defaultValues: { title: "", period: "weekly", metric: "workouts", target: 3, dueDate: "" }
  });
  const reminderForm = useForm<ReminderForm>({
    defaultValues: { title: "", planId: undefined, time: "07:00" }
  });
  const recordForm = useForm<RecordForm>({
    defaultValues: { date: dayjs().format("YYYY-MM-DD"), notes: "" }
  });

  const latestMeasurement = measurements?.[0];
  const streak = currentStreak(sessions?.map((session) => session.date) ?? []);
  const monthStart = dayjs().startOf("month");
  const monthSessions = (sessions ?? []).filter((session) => dayjs(session.date).isAfter(monthStart));
  const yearSessions = (sessions ?? []).filter((session) => dayjs(session.date).isAfter(dayjs().startOf("year")));
  const achievements = [
    { label: "First Finish", unlocked: Boolean((sessions ?? []).length), icon: Trophy },
    { label: "3-Day Streak", unlocked: streak >= 3, icon: Flame },
    { label: "10 Workouts", unlocked: (sessions ?? []).length >= 10, icon: Award }
  ];

  const calendarDays = useMemo(() => {
    const start = dayjs().startOf("month");
    return Array.from({ length: start.daysInMonth() }, (_, index) => {
      const date = start.add(index, "day");
      return {
        date,
        sessions: (sessions ?? []).filter((session) => dayjs(session.date).isSame(date, "day")).length,
        reminders: (reminders ?? []).filter((reminder) => reminder.enabled && reminder.daysOfWeek.includes(date.day())).length
      };
    });
  }, [reminders, sessions]);

  async function saveMeasurement(values: MeasurementForm) {
    const bmi = calculateBmi(values.weight, values.height, units);
    await db.bodyMeasurements.add({
      date: dayjs(values.date).toISOString(),
      weight: values.weight || undefined,
      height: values.height || undefined,
      bodyFat: values.bodyFat || undefined,
      chest: values.chest || undefined,
      waist: values.waist || undefined,
      hips: values.hips || undefined,
      bmi,
      photoBlob: fileToBlob(values.photo),
      notes: values.notes
    });
    measurementForm.reset({ date: dayjs().format("YYYY-MM-DD"), notes: "" });
    toast.success("Measurement saved");
  }

  async function saveGoal(values: GoalForm) {
    await db.goals.add({
      title: values.title,
      period: values.period,
      metric: values.metric,
      target: Number(values.target),
      dueDate: values.dueDate ? dayjs(values.dueDate).toISOString() : undefined,
      isComplete: false,
      createdAt: new Date().toISOString()
    });
    goalForm.reset({ title: "", period: "weekly", metric: "workouts", target: 3, dueDate: "" });
    toast.success("Goal saved");
  }

  async function saveTemplateFromPlan() {
    const planId = Number(templatePlanId);
    if (!planId) return;
    const plan = await getPlanWithExercises(planId);
    if (!plan) return;
    await db.templates.add({
      name: `${plan.name} Template`,
      focus: plan.description || "Workout",
      difficulty: plan.difficulty,
      estimatedTime: plan.estimatedTime,
      exercises: plan.exercises.map<TemplateExercise>((item) => ({
        exerciseId: item.exerciseId,
        sets: item.sets,
        reps: item.reps,
        duration: item.duration,
        rest: item.rest,
        weight: item.weight,
        notes: item.notes
      })),
      createdAt: new Date().toISOString()
    });
    toast.success("Template saved");
  }

  async function createPlanFromTemplate(templateId?: number) {
    const template = await db.templates.get(templateId ?? 0);
    if (!template) return;
    const now = new Date().toISOString();
    const planId = await db.workoutPlans.add({
      name: template.name.replace(/ Template$/, ""),
      description: template.focus,
      difficulty: template.difficulty,
      estimatedTime: template.estimatedTime,
      createdAt: now,
      updatedAt: now
    });
    await db.planExercises.bulkAdd(
      template.exercises.map((item, order) => ({
        ...item,
        planId,
        order
      }))
    );
    toast.success("Plan created from template");
  }

  async function createRandomPlan() {
    const pool = [...(exercises ?? [])].sort(() => Math.random() - 0.5).slice(0, randomCount);
    if (!pool.length) {
      toast.error("Add exercises first");
      return;
    }
    const now = new Date().toISOString();
    const planId = await db.workoutPlans.add({
      name: `Random ${dayjs().format("MMM D")}`,
      description: "Generated from your local exercise library.",
      difficulty: "Intermediate" as Difficulty,
      estimatedTime: Math.max(10, pool.length * 5),
      createdAt: now,
      updatedAt: now
    });
    await db.planExercises.bulkAdd(
      pool.map((exercise, order) => ({
        planId,
        exerciseId: exercise.id!,
        order,
        sets: exercise.defaultSets,
        reps: exercise.defaultReps,
        duration: exercise.defaultDuration,
        rest: exercise.defaultRest,
        weight: undefined,
        notes: ""
      }))
    );
    toast.success("Random plan created");
  }

  async function saveReminder(values: ReminderForm) {
    await db.reminders.add({
      title: values.title,
      planId: values.planId ? Number(values.planId) : undefined,
      daysOfWeek: reminderDays,
      time: values.time,
      enabled: true,
      createdAt: new Date().toISOString()
    });
    reminderForm.reset({ title: "", planId: undefined, time: "07:00" });
    toast.success("Reminder saved");
  }

  async function saveRecord(values: RecordForm) {
    await db.records.add({
      exerciseId: Number(values.exerciseId),
      date: dayjs(values.date).toISOString(),
      weight: values.weight || undefined,
      reps: values.reps || undefined,
      duration: values.duration || undefined,
      notes: values.notes
    });
    recordForm.reset({ date: dayjs().format("YYYY-MM-DD"), notes: "" });
    toast.success("Record saved");
  }

  const bestRecords = useMemo(() => {
    const byExercise = new Map<number, RecordEntry>();
    for (const record of records ?? []) {
      const previous = byExercise.get(record.exerciseId);
      const recordScore = (record.weight ?? 0) * (record.reps ?? 1) + (record.duration ?? 0);
      const previousScore = previous ? (previous.weight ?? 0) * (previous.reps ?? 1) + (previous.duration ?? 0) : -1;
      if (recordScore > previousScore) byExercise.set(record.exerciseId, record);
    }
    return Array.from(byExercise.values());
  }, [records]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-black">Progress</h2>
        <p className="text-sm text-muted-foreground">Phase 2 tracking, templates, goals, and training insights.</p>
      </div>

      <div className="flex gap-2 overflow-x-auto rounded-lg bg-muted p-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "min-h-10 rounded-md px-3 text-sm font-bold transition",
              tab === item.id ? "bg-card text-primary shadow-sm" : "text-muted-foreground"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-2xl font-black">{monthSessions.length}</p>
                <p className="text-sm font-semibold text-muted-foreground">month workouts</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-2xl font-black">{formatSeconds(monthSessions.reduce((sum, session) => sum + session.duration, 0))}</p>
                <p className="text-sm font-semibold text-muted-foreground">month time</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-2xl font-black">{yearSessions.length}</p>
                <p className="text-sm font-semibold text-muted-foreground">year workouts</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Calendar</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted-foreground">
                {weekDays.map((day) => <span key={day}>{day}</span>)}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: dayjs().startOf("month").day() }).map((_, index) => (
                  <span key={index} />
                ))}
                {calendarDays.map((day) => (
                  <div key={day.date.toString()} className="min-h-14 rounded-md border bg-background p-1">
                    <p className="text-xs font-bold">{day.date.date()}</p>
                    <div className="mt-1 flex gap-1">
                      {day.sessions ? <span className="h-2 w-2 rounded-full bg-primary" /> : null}
                      {day.reminders ? <span className="h-2 w-2 rounded-full bg-accent" /> : null}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Badges</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-3">
              {achievements.map((achievement) => (
                <div
                  key={achievement.label}
                  className={cn("rounded-md border p-3", achievement.unlocked ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}
                >
                  <achievement.icon className="h-5 w-5" />
                  <p className="mt-2 font-bold">{achievement.label}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "body" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Body Measurement</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={measurementForm.handleSubmit(saveMeasurement)} className="grid gap-3 sm:grid-cols-3">
                <Field><Label>Date</Label><Input type="date" {...measurementForm.register("date", { required: true })} /></Field>
                <Field><Label>Weight</Label><Input type="number" step="0.1" {...measurementForm.register("weight", { valueAsNumber: true })} /></Field>
                <Field><Label>Height</Label><Input type="number" step="0.1" {...measurementForm.register("height", { valueAsNumber: true })} /></Field>
                <Field><Label>Body fat %</Label><Input type="number" step="0.1" {...measurementForm.register("bodyFat", { valueAsNumber: true })} /></Field>
                <Field><Label>Chest</Label><Input type="number" step="0.1" {...measurementForm.register("chest", { valueAsNumber: true })} /></Field>
                <Field><Label>Waist</Label><Input type="number" step="0.1" {...measurementForm.register("waist", { valueAsNumber: true })} /></Field>
                <Field><Label>Hips</Label><Input type="number" step="0.1" {...measurementForm.register("hips", { valueAsNumber: true })} /></Field>
                <Field><Label>Photo</Label><Input type="file" accept="image/*" {...measurementForm.register("photo")} /></Field>
                <Field className="sm:col-span-3"><Label>Notes</Label><Textarea {...measurementForm.register("notes")} /></Field>
                <Button type="submit" className="sm:col-span-3">Save Measurement</Button>
              </form>
            </CardContent>
          </Card>
          {latestMeasurement && (
            <Card>
              <CardContent className="grid grid-cols-[5rem_1fr] gap-4 p-4">
                <BlobImage blob={latestMeasurement.photoBlob} alt="Progress photo" className="h-20 w-20" />
                <div>
                  <p className="font-bold">{dayjs(latestMeasurement.date).format("MMM D, YYYY")}</p>
                  <p className="text-sm text-muted-foreground">Weight {latestMeasurement.weight ?? "-"} • BMI {latestMeasurement.bmi ?? "-"}</p>
                  <p className="text-sm text-muted-foreground">Body fat {latestMeasurement.bodyFat ?? "-"}%</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {tab === "goals" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Goal</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={goalForm.handleSubmit(saveGoal)} className="grid gap-3 sm:grid-cols-5">
                <Field className="sm:col-span-2"><Label>Title</Label><Input {...goalForm.register("title", { required: true })} /></Field>
                <Field><Label>Period</Label><Select {...goalForm.register("period")}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></Select></Field>
                <Field><Label>Metric</Label><Select {...goalForm.register("metric")}><option value="workouts">Workouts</option><option value="minutes">Minutes</option><option value="calories">Calories</option><option value="weight">Weight</option></Select></Field>
                <Field><Label>Target</Label><Input type="number" step="0.1" {...goalForm.register("target", { valueAsNumber: true, required: true })} /></Field>
                <Field><Label>Due</Label><Input type="date" {...goalForm.register("dueDate")} /></Field>
                <Button type="submit" className="sm:col-span-4">Save Goal</Button>
              </form>
            </CardContent>
          </Card>
          <div className="space-y-2">
            {goals?.map((goal) => {
              const value = getGoalValue(goal, sessions ?? [], latestMeasurement?.weight);
              const percent = goal.metric === "weight" ? (value ? 100 : 0) : Math.min(100, Math.round((value / goal.target) * 100));
              return (
                <Card key={goal.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div><p className="font-bold">{goal.title}</p><p className="text-sm text-muted-foreground">{value} / {goal.target} {goal.metric}</p></div>
                      <Button variant={goal.isComplete ? "secondary" : "outline"} size="icon" onClick={() => goal.id && void db.goals.update(goal.id, { isComplete: !goal.isComplete })}><Check className="h-4 w-4" /></Button>
                    </div>
                    <div className="mt-3 h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} /></div>
                  </CardContent>
                </Card>
              );
            })}
            {!goals?.length && <EmptyState title="No goals yet" body="Set a training or body target." />}
          </div>
        </div>
      )}

      {tab === "templates" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Templates & Generator</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <Field><Label>Source plan</Label><Select value={templatePlanId} onChange={(event) => setTemplatePlanId(event.target.value)}><option value="">Choose plan</option>{plans?.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</Select></Field>
              <div className="flex items-end"><Button className="w-full" onClick={() => void saveTemplateFromPlan()}><CopyPlus className="h-4 w-4" />Save Template</Button></div>
              <Field><Label>Random exercise count</Label><Input type="number" min={1} value={randomCount} onChange={(event) => setRandomCount(Number(event.target.value) || 1)} /></Field>
              <div className="flex items-end"><Button variant="outline" className="w-full" onClick={() => void createRandomPlan()}><Shuffle className="h-4 w-4" />Generate Plan</Button></div>
            </CardContent>
          </Card>
          <div className="grid gap-3 sm:grid-cols-2">
            {templates?.map((template) => (
              <Card key={template.id}>
                <CardContent className="space-y-3 p-4">
                  <div><p className="font-bold">{template.name}</p><p className="text-sm text-muted-foreground">{template.focus}</p></div>
                  <div className="flex gap-1"><Badge>{template.difficulty}</Badge><Badge>{template.exercises.length} exercises</Badge></div>
                  <Button variant="outline" onClick={() => void createPlanFromTemplate(template.id)}>Create Plan</Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === "reminders" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Reminder</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={reminderForm.handleSubmit(saveReminder)} className="grid gap-3 sm:grid-cols-3">
                <Field><Label>Title</Label><Input {...reminderForm.register("title", { required: true })} /></Field>
                <Field><Label>Plan</Label><Select {...reminderForm.register("planId", { valueAsNumber: true })}><option value="">No plan</option>{plans?.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</Select></Field>
                <Field><Label>Time</Label><Input type="time" {...reminderForm.register("time", { required: true })} /></Field>
                <div className="flex flex-wrap gap-2 sm:col-span-3">
                  {weekDays.map((day, index) => (
                    <button key={day} type="button" onClick={() => setReminderDays((days) => days.includes(index) ? days.filter((item) => item !== index) : [...days, index])} className={cn("rounded-md border px-3 py-2 text-sm font-bold", reminderDays.includes(index) && "bg-primary text-primary-foreground")}>{day}</button>
                  ))}
                </div>
                <Button type="submit" className="sm:col-span-3">Save Reminder</Button>
              </form>
            </CardContent>
          </Card>
          {reminders?.map((reminder) => (
            <Card key={reminder.id}><CardContent className="flex items-center justify-between p-4"><div><p className="font-bold">{reminder.title}</p><p className="text-sm text-muted-foreground">{reminder.time} • {reminder.daysOfWeek.map((day) => weekDays[day]).join(", ")}</p></div><Button variant="outline" onClick={() => reminder.id && void db.reminders.update(reminder.id, { enabled: !reminder.enabled })}>{reminder.enabled ? "On" : "Off"}</Button></CardContent></Card>
          ))}
        </div>
      )}

      {tab === "records" && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Record</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={recordForm.handleSubmit(saveRecord)} className="grid gap-3 sm:grid-cols-3">
                <Field><Label>Exercise</Label><Select {...recordForm.register("exerciseId", { valueAsNumber: true, required: true })}><option value="">Choose exercise</option>{exercises?.map((exercise) => <option key={exercise.id} value={exercise.id}>{exercise.name}</option>)}</Select></Field>
                <Field><Label>Date</Label><Input type="date" {...recordForm.register("date", { required: true })} /></Field>
                <Field><Label>Weight</Label><Input type="number" step="0.5" {...recordForm.register("weight", { valueAsNumber: true })} /></Field>
                <Field><Label>Reps</Label><Input type="number" {...recordForm.register("reps", { valueAsNumber: true })} /></Field>
                <Field><Label>Duration</Label><Input type="number" {...recordForm.register("duration", { valueAsNumber: true })} /></Field>
                <Field><Label>Notes</Label><Input {...recordForm.register("notes")} /></Field>
                <Button type="submit" className="sm:col-span-3">Save Record</Button>
              </form>
            </CardContent>
          </Card>
          <div className="grid gap-3 sm:grid-cols-2">
            {bestRecords.map((record) => {
              const exercise = exercises?.find((item) => item.id === record.exerciseId);
              return <Card key={record.id}><CardContent className="p-4"><p className="font-bold">{exercise?.name ?? "Exercise"}</p><p className="text-sm text-muted-foreground">{record.weight ?? "-"} weight • {record.reps ?? "-"} reps • {record.duration ?? "-"}s</p><p className="mt-1 text-xs text-muted-foreground">{dayjs(record.date).format("MMM D, YYYY")}</p></CardContent></Card>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
