import Dexie, { type Table } from "dexie";

export type Difficulty = "Beginner" | "Intermediate" | "Advanced";
export type UnitSystem = "metric" | "imperial";
export type ThemeMode = "light" | "dark";

export interface Exercise {
  id?: number;
  name: string;
  category: string;
  difficulty: Difficulty;
  equipment: string;
  targetMuscle: string;
  secondaryMuscles: string[];
  instructions: string;
  defaultSets: number;
  defaultReps?: number;
  defaultDuration?: number;
  defaultRest: number;
  calories: number;
  tags: string[];
  imageBlob?: Blob;
  isFavorite: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutPlan {
  id?: number;
  name: string;
  description: string;
  coverImage?: Blob;
  difficulty: Difficulty;
  estimatedTime: number;
  createdAt: string;
  updatedAt: string;
}

export interface PlanExercise {
  id?: number;
  planId: number;
  exerciseId: number;
  order: number;
  sets: number;
  reps?: number;
  duration?: number;
  rest: number;
  weight?: number;
  notes: string;
}

export interface CompletedExercise {
  planExerciseId?: number;
  exerciseId: number;
  name: string;
  sets: number;
  reps?: number;
  duration?: number;
  weight?: number;
  skipped: boolean;
}

export interface Session {
  id?: number;
  planId: number;
  planName: string;
  date: string;
  duration: number;
  caloriesBurned: number;
  completedExercises: CompletedExercise[];
  skippedExercises: CompletedExercise[];
  completionPercent: number;
  notes: string;
}

export interface Settings {
  id: number;
  theme: ThemeMode;
  accentColor: string;
  units: UnitSystem;
  keepScreenAwake: boolean;
  customAccent?: string;
  voiceName?: string;
}

export interface PlanWithExercises extends WorkoutPlan {
  exercises: Array<PlanExercise & { exercise?: Exercise }>;
}

export interface BodyMeasurement {
  id?: number;
  date: string;
  weight?: number;
  height?: number;
  bodyFat?: number;
  chest?: number;
  waist?: number;
  hips?: number;
  bmi?: number;
  photoBlob?: Blob;
  notes: string;
}

export type GoalPeriod = "daily" | "weekly" | "monthly";
export type GoalMetric = "workouts" | "minutes" | "calories" | "weight";

export interface Goal {
  id?: number;
  title: string;
  period: GoalPeriod;
  metric: GoalMetric;
  target: number;
  dueDate?: string;
  isComplete: boolean;
  createdAt: string;
}

export interface TemplateExercise {
  exerciseId: number;
  sets: number;
  reps?: number;
  duration?: number;
  rest: number;
  weight?: number;
  notes: string;
}

export interface Template {
  id?: number;
  name: string;
  focus: string;
  difficulty: Difficulty;
  estimatedTime: number;
  exercises: TemplateExercise[];
  createdAt: string;
}

export interface Reminder {
  id?: number;
  title: string;
  planId?: number;
  daysOfWeek: number[];
  time: string;
  enabled: boolean;
  createdAt: string;
}

export interface RecordEntry {
  id?: number;
  exerciseId: number;
  date: string;
  weight?: number;
  reps?: number;
  duration?: number;
  notes: string;
}

export const DEFAULT_SETTINGS: Settings = {
  id: 1,
  theme: "light",
  accentColor: "160 84% 39%",
  units: "metric",
  keepScreenAwake: true
};

class WorkoutDatabase extends Dexie {
  exercises!: Table<Exercise, number>;
  workoutPlans!: Table<WorkoutPlan, number>;
  planExercises!: Table<PlanExercise, number>;
  sessions!: Table<Session, number>;
  settings!: Table<Settings, number>;
  bodyMeasurements!: Table<BodyMeasurement, number>;
  goals!: Table<Goal, number>;
  templates!: Table<Template, number>;
  reminders!: Table<Reminder, number>;
  records!: Table<RecordEntry, number>;

  constructor() {
    super("pulseplan-offline-db");
    this.version(1).stores({
      exercises: "++id, name, category, difficulty, equipment, targetMuscle, isFavorite, isArchived, updatedAt",
      workoutPlans: "++id, name, difficulty, estimatedTime, updatedAt",
      planExercises: "++id, planId, exerciseId, order",
      sessions: "++id, planId, date, completionPercent",
      settings: "id"
    });
    this.version(2).stores({
      exercises: "++id, name, category, difficulty, equipment, targetMuscle, isFavorite, isArchived, updatedAt",
      workoutPlans: "++id, name, difficulty, estimatedTime, updatedAt",
      planExercises: "++id, planId, exerciseId, order",
      sessions: "++id, planId, date, completionPercent",
      settings: "id",
      bodyMeasurements: "++id, date, weight, bmi",
      goals: "++id, period, metric, dueDate, isComplete",
      templates: "++id, name, focus, difficulty",
      reminders: "++id, planId, time, enabled",
      records: "++id, exerciseId, date, weight, reps, duration"
    });
  }
}

export const db = new WorkoutDatabase();

export async function ensureSettings() {
  const existing = await db.settings.get(1);
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function getPlanWithExercises(planId: number): Promise<PlanWithExercises | undefined> {
  const plan = await db.workoutPlans.get(planId);
  if (!plan) return undefined;
  const planExercises = await db.planExercises.where("planId").equals(planId).sortBy("order");
  const exercises = await db.exercises.bulkGet(planExercises.map((item) => item.exerciseId));
  return {
    ...plan,
    exercises: planExercises.map((item, index) => ({
      ...item,
      exercise: exercises[index]
    }))
  };
}

export async function reorderPlanExercises(planId: number, orderedIds: number[]) {
  await db.transaction("rw", db.planExercises, async () => {
    await Promise.all(
      orderedIds.map((id, index) =>
        db.planExercises.update(id, {
          planId,
          order: index
        })
      )
    );
  });
}

export async function deletePlan(planId: number) {
  await db.transaction("rw", db.workoutPlans, db.planExercises, async () => {
    await db.planExercises.where("planId").equals(planId).delete();
    await db.workoutPlans.delete(planId);
  });
}

async function blobToDataUrl(blob?: Blob) {
  if (!blob) return undefined;
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlob(dataUrl?: string) {
  if (!dataUrl) return undefined;
  const [meta, base64] = dataUrl.split(",");
  const mime = meta.match(/data:(.*);base64/)?.[1] ?? "application/octet-stream";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function exportDatabase() {
  const [exercises, workoutPlans, planExercises, sessions, settings, bodyMeasurements, goals, templates, reminders, records] = await Promise.all([
    db.exercises.toArray(),
    db.workoutPlans.toArray(),
    db.planExercises.toArray(),
    db.sessions.toArray(),
    db.settings.toArray(),
    db.bodyMeasurements.toArray(),
    db.goals.toArray(),
    db.templates.toArray(),
    db.reminders.toArray(),
    db.records.toArray()
  ]);

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    exercises: await Promise.all(
      exercises.map(async (exercise) => ({
        ...exercise,
        imageBlob: await blobToDataUrl(exercise.imageBlob)
      }))
    ),
    workoutPlans: await Promise.all(
      workoutPlans.map(async (plan) => ({
        ...plan,
        coverImage: await blobToDataUrl(plan.coverImage)
      }))
    ),
    planExercises,
    sessions,
    settings,
    bodyMeasurements: await Promise.all(
      bodyMeasurements.map(async (measurement) => ({
        ...measurement,
        photoBlob: await blobToDataUrl(measurement.photoBlob)
      }))
    ),
    goals,
    templates,
    reminders,
    records
  };

  return JSON.stringify(payload, null, 2);
}

export async function importDatabase(json: string) {
  const payload = JSON.parse(json) as {
    exercises?: Array<Omit<Exercise, "imageBlob"> & { imageBlob?: string }>;
    workoutPlans?: Array<Omit<WorkoutPlan, "coverImage"> & { coverImage?: string }>;
    planExercises?: PlanExercise[];
    sessions?: Session[];
    settings?: Settings[];
    bodyMeasurements?: Array<Omit<BodyMeasurement, "photoBlob"> & { photoBlob?: string }>;
    goals?: Goal[];
    templates?: Template[];
    reminders?: Reminder[];
    records?: RecordEntry[];
  };

  await db.transaction("rw", [db.exercises, db.workoutPlans, db.planExercises, db.sessions, db.settings, db.bodyMeasurements, db.goals, db.templates, db.reminders, db.records], async () => {
    await Promise.all([
      db.exercises.clear(),
      db.workoutPlans.clear(),
      db.planExercises.clear(),
      db.sessions.clear(),
      db.settings.clear(),
      db.bodyMeasurements.clear(),
      db.goals.clear(),
      db.templates.clear(),
      db.reminders.clear(),
      db.records.clear()
    ]);

    await db.exercises.bulkAdd(
      (payload.exercises ?? []).map((exercise) => ({
        ...exercise,
        imageBlob: dataUrlToBlob(exercise.imageBlob)
      }))
    );
    await db.workoutPlans.bulkAdd(
      (payload.workoutPlans ?? []).map((plan) => ({
        ...plan,
        coverImage: dataUrlToBlob(plan.coverImage)
      }))
    );
    await db.planExercises.bulkAdd(payload.planExercises ?? []);
    await db.sessions.bulkAdd(payload.sessions ?? []);
    await db.settings.bulkPut(payload.settings?.length ? payload.settings : [DEFAULT_SETTINGS]);
    await db.bodyMeasurements.bulkAdd(
      (payload.bodyMeasurements ?? []).map((measurement) => ({
        ...measurement,
        photoBlob: dataUrlToBlob(measurement.photoBlob)
      }))
    );
    await db.goals.bulkAdd(payload.goals ?? []);
    await db.templates.bulkAdd(payload.templates ?? []);
    await db.reminders.bulkAdd(payload.reminders ?? []);
    await db.records.bulkAdd(payload.records ?? []);
  });
}

export async function resetDatabase() {
  await db.transaction("rw", [db.exercises, db.workoutPlans, db.planExercises, db.sessions, db.settings, db.bodyMeasurements, db.goals, db.templates, db.reminders, db.records], async () => {
    await Promise.all([
      db.exercises.clear(),
      db.workoutPlans.clear(),
      db.planExercises.clear(),
      db.sessions.clear(),
      db.settings.clear(),
      db.bodyMeasurements.clear(),
      db.goals.clear(),
      db.templates.clear(),
      db.reminders.clear(),
      db.records.clear()
    ]);
    await db.settings.put(DEFAULT_SETTINGS);
  });
}
