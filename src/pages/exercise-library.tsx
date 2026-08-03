import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useLiveQuery } from "dexie-react-hooks";
import { Heart, Pencil, Search, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import { BlobImage } from "@/components/blob-image";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { db, type Difficulty, type Exercise } from "@/lib/db";
import { cn, fileToBlob } from "@/lib/utils";

type ExerciseForm = {
  name: string;
  category: string;
  difficulty: Difficulty;
  equipment: string;
  targetMuscle: string;
  secondaryMuscles: string;
  instructions: string;
  defaultSets: number;
  defaultReps?: number;
  defaultDuration?: number;
  defaultRest: number;
  calories: number;
  tags: string;
  image?: FileList;
};

const emptyValues: ExerciseForm = {
  name: "",
  category: "Strength",
  difficulty: "Beginner",
  equipment: "Bodyweight",
  targetMuscle: "",
  secondaryMuscles: "",
  instructions: "",
  defaultSets: 3,
  defaultReps: 10,
  defaultDuration: undefined,
  defaultRest: 60,
  calories: 8,
  tags: "",
  image: undefined
};

function listFromCsv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function formFromExercise(exercise: Exercise): ExerciseForm {
  return {
    name: exercise.name,
    category: exercise.category,
    difficulty: exercise.difficulty,
    equipment: exercise.equipment,
    targetMuscle: exercise.targetMuscle,
    secondaryMuscles: exercise.secondaryMuscles.join(", "),
    instructions: exercise.instructions,
    defaultSets: exercise.defaultSets,
    defaultReps: exercise.defaultReps,
    defaultDuration: exercise.defaultDuration,
    defaultRest: exercise.defaultRest,
    calories: exercise.calories,
    tags: exercise.tags.join(", "),
    image: undefined
  };
}

export function ExerciseLibrary() {
  const exercises = useLiveQuery(() => db.exercises.filter((exercise) => !exercise.isArchived).toArray(), []);
  const [editing, setEditing] = useState<Exercise | undefined>();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const { register, handleSubmit, reset } = useForm<ExerciseForm>({ defaultValues: emptyValues });

  const filtered = useMemo(() => {
    return (exercises ?? []).filter((exercise) => {
      const haystack = [exercise.name, exercise.category, exercise.equipment, exercise.targetMuscle, ...exercise.tags]
        .join(" ")
        .toLowerCase();
      return (
        haystack.includes(query.toLowerCase()) &&
        (category === "all" || exercise.category === category) &&
        (equipment === "all" || exercise.equipment === equipment) &&
        (difficulty === "all" || exercise.difficulty === difficulty)
      );
    });
  }, [category, difficulty, equipment, exercises, query]);

  const categories = Array.from(new Set((exercises ?? []).map((exercise) => exercise.category))).sort();
  const equipmentOptions = Array.from(new Set((exercises ?? []).map((exercise) => exercise.equipment))).sort();

  async function onSubmit(values: ExerciseForm) {
    const now = new Date().toISOString();
    const imageBlob = fileToBlob(values.image);
    const payload: Exercise = {
      id: editing?.id,
      name: values.name.trim(),
      category: values.category.trim(),
      difficulty: values.difficulty,
      equipment: values.equipment.trim(),
      targetMuscle: values.targetMuscle.trim(),
      secondaryMuscles: listFromCsv(values.secondaryMuscles),
      instructions: values.instructions.trim(),
      defaultSets: Number(values.defaultSets) || 1,
      defaultReps: values.defaultReps ? Number(values.defaultReps) : undefined,
      defaultDuration: values.defaultDuration ? Number(values.defaultDuration) : undefined,
      defaultRest: Number(values.defaultRest) || 0,
      calories: Number(values.calories) || 0,
      tags: listFromCsv(values.tags),
      imageBlob: imageBlob ?? editing?.imageBlob,
      isFavorite: editing?.isFavorite ?? false,
      isArchived: false,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now
    };
    await db.exercises.put(payload);
    toast.success(editing ? "Exercise updated" : "Exercise added");
    setEditing(undefined);
    reset(emptyValues);
  }

  function startEdit(exercise: Exercise) {
    setEditing(exercise);
    reset(formFromExercise(exercise));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function archiveExercise(exercise: Exercise) {
    if (!exercise.id || !window.confirm("Archive this exercise? Existing workout history stays intact.")) return;
    await db.exercises.update(exercise.id, { isArchived: true, updatedAt: new Date().toISOString() });
    toast.success("Exercise archived");
  }

  async function toggleFavorite(exercise: Exercise) {
    if (!exercise.id) return;
    await db.exercises.update(exercise.id, { isFavorite: !exercise.isFavorite, updatedAt: new Date().toISOString() });
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-black">Exercise Library</h2>
        <p className="text-sm text-muted-foreground">Create reusable exercises with offline images and defaults.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{editing ? "Edit Exercise" : "Add Exercise"}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>Name</Label>
              <Input {...register("name", { required: true })} placeholder="Push-up" />
            </Field>
            <Field>
              <Label>Category</Label>
              <Input {...register("category", { required: true })} placeholder="Strength" />
            </Field>
            <Field>
              <Label>Difficulty</Label>
              <Select {...register("difficulty")}>
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </Select>
            </Field>
            <Field>
              <Label>Equipment</Label>
              <Input {...register("equipment", { required: true })} placeholder="Dumbbells, mat, bodyweight" />
            </Field>
            <Field>
              <Label>Target Muscle</Label>
              <Input {...register("targetMuscle", { required: true })} placeholder="Chest" />
            </Field>
            <Field>
              <Label>Secondary Muscles</Label>
              <Input {...register("secondaryMuscles")} placeholder="Shoulders, triceps" />
            </Field>
            <Field>
              <Label>Sets</Label>
              <Input type="number" min={1} {...register("defaultSets", { valueAsNumber: true, required: true })} />
            </Field>
            <Field>
              <Label>Reps</Label>
              <Input type="number" min={0} {...register("defaultReps", { valueAsNumber: true })} />
            </Field>
            <Field>
              <Label>Duration seconds</Label>
              <Input type="number" min={0} {...register("defaultDuration", { valueAsNumber: true })} />
            </Field>
            <Field>
              <Label>Rest seconds</Label>
              <Input type="number" min={0} {...register("defaultRest", { valueAsNumber: true, required: true })} />
            </Field>
            <Field>
              <Label>Calories</Label>
              <Input type="number" min={0} {...register("calories", { valueAsNumber: true, required: true })} />
            </Field>
            <Field>
              <Label>Tags</Label>
              <Input {...register("tags")} placeholder="upper body, push" />
            </Field>
            <Field className="sm:col-span-2">
              <Label>Instructions</Label>
              <Textarea {...register("instructions")} placeholder="Setup, movement cues, and safety notes." />
            </Field>
            <Field className="sm:col-span-2">
              <Label>Image</Label>
              <Input type="file" accept="image/*" {...register("image")} />
            </Field>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit">{editing ? "Save Exercise" : "Add Exercise"}</Button>
              {editing && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(undefined);
                    reset(emptyValues);
                  }}
                >
                  <X className="h-4 w-4" />
                  Cancel
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="relative md:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" />
        </div>
        <Select value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="all">All categories</option>
          {categories.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Select value={equipment} onChange={(event) => setEquipment(event.target.value)}>
          <option value="all">All equipment</option>
          {equipmentOptions.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select>
        <Select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="all">All difficulties</option>
          <option>Beginner</option>
          <option>Intermediate</option>
          <option>Advanced</option>
        </Select>
      </div>

      {filtered.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((exercise) => (
            <Card key={exercise.id}>
              <CardContent className="grid grid-cols-[5rem_1fr] gap-4 p-4">
                <BlobImage blob={exercise.imageBlob} alt={exercise.name} className="h-20 w-20" />
                <div className="min-w-0 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{exercise.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {exercise.category} • {exercise.equipment}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => void toggleFavorite(exercise)}>
                      <Heart className={cn("h-4 w-4", exercise.isFavorite && "fill-primary text-primary")} />
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Badge>{exercise.difficulty}</Badge>
                    <Badge>{exercise.targetMuscle}</Badge>
                    <Badge>
                      {exercise.defaultSets}x{exercise.defaultReps || `${exercise.defaultDuration || 0}s`}
                    </Badge>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => startEdit(exercise)}>
                      <Pencil className="h-4 w-4" />
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void archiveExercise(exercise)}>
                      <Trash2 className="h-4 w-4" />
                      Archive
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No exercises found" body="Add an exercise or adjust the filters." />
      )}
    </div>
  );
}
