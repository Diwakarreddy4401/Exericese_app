import { useRef, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { useLiveQuery } from "dexie-react-hooks";
import { Heart, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import { BlobImage } from "@/components/blob-image";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { db, type Difficulty, type Exercise } from "@/lib/db";
import { cn, fileToBlob } from "@/lib/utils";

type ExerciseForm = {
  name: string;
  difficulty: Difficulty;
  targetMuscle: string;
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
  difficulty: "Beginner",
  targetMuscle: "",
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
    difficulty: exercise.difficulty,
    targetMuscle: exercise.targetMuscle,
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
  const [modalOpen, setModalOpen] = useState(false);
  const [removeImage, setRemoveImage] = useState(false);
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState("all");
  const { register, handleSubmit, reset } = useForm<ExerciseForm>({ defaultValues: emptyValues });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    return (exercises ?? []).filter((exercise) => {
      const haystack = [exercise.name, exercise.targetMuscle, ...exercise.tags]
        .join(" ")
        .toLowerCase();
      return (
        haystack.includes(query.toLowerCase()) &&
        (difficulty === "all" || exercise.difficulty === difficulty)
      );
    });
  }, [difficulty, exercises, query]);

  function openAddModal() {
    setEditing(undefined);
    setRemoveImage(false);
    reset(emptyValues);
    setModalOpen(true);
  }

  function startEdit(exercise: Exercise) {
    setEditing(exercise);
    setRemoveImage(false);
    reset(formFromExercise(exercise));
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(undefined);
    setRemoveImage(false);
    reset(emptyValues);
  }

  async function onSubmit(values: ExerciseForm) {
    const now = new Date().toISOString();
    const imageBlob = fileToBlob(values.image);
    // If user picked a new file, use it; if they removed the old one, clear it; otherwise keep existing.
    const resolvedImage = imageBlob ?? (removeImage ? undefined : editing?.imageBlob);
    const payload: Exercise = {
      id: editing?.id,
      name: values.name.trim(),
      category: editing?.category ?? "",
      difficulty: values.difficulty,
      equipment: editing?.equipment ?? "",
      targetMuscle: values.targetMuscle.trim(),
      secondaryMuscles: editing?.secondaryMuscles ?? [],
      instructions: values.instructions.trim(),
      defaultSets: Number(values.defaultSets) || 1,
      defaultReps: values.defaultReps ? Number(values.defaultReps) : undefined,
      defaultDuration: values.defaultDuration ? Number(values.defaultDuration) : undefined,
      defaultRest: Number(values.defaultRest) || 0,
      calories: Number(values.calories) || 0,
      tags: listFromCsv(values.tags),
      imageBlob: resolvedImage,
      isFavorite: editing?.isFavorite ?? false,
      isArchived: false,
      createdAt: editing?.createdAt ?? now,
      updatedAt: now
    };
    await db.exercises.put(payload);
    toast.success(editing ? "Exercise updated" : "Exercise added");
    closeModal();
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
      {/* Page header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">Exercise Library</h2>
          <p className="text-sm text-muted-foreground">Create reusable exercises with offline images and defaults.</p>
        </div>
        <Button onClick={openAddModal}>
          <Plus className="h-4 w-4" />
          Add Exercise
        </Button>
      </div>

      {/* Search + filter */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search" />
        </div>
        <Select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
          <option value="all">All difficulties</option>
          <option>Beginner</option>
          <option>Intermediate</option>
          <option>Advanced</option>
        </Select>
      </div>

      {/* Exercise cards */}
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
                      <p className="text-sm text-muted-foreground">{exercise.targetMuscle}</p>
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

      {/* Add / Edit modal */}
      <Dialog
        open={modalOpen}
        onClose={closeModal}
        title={editing ? "Edit Exercise" : "Add Exercise"}
        description={editing ? "Update the details below and save." : "Fill in the details to add a new exercise."}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 sm:grid-cols-2">
          <Field>
            <Label>Name</Label>
            <Input {...register("name", { required: true })} placeholder="Push-up" />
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
            <Label>Target Muscle</Label>
            <Input {...register("targetMuscle", { required: true })} placeholder="Chest" />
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
            {/* Existing image preview + remove */}
            {editing?.imageBlob && !removeImage && (
              <div className="mb-2 flex items-center gap-3">
                <img
                  src={URL.createObjectURL(editing.imageBlob)}
                  alt="Current"
                  className="h-16 w-16 rounded-md object-cover border border-border"
                />
                <div className="space-y-0.5">
                  <p className="text-xs text-muted-foreground">Current image</p>
                  <button
                    type="button"
                    onClick={() => {
                      setRemoveImage(true);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-destructive hover:bg-destructive/10 transition-colors"
                  >
                    <X className="h-3 w-3" />
                    Remove image
                  </button>
                </div>
              </div>
            )}
            {removeImage && (
              <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                <X className="h-3 w-3 text-destructive" />
                Image will be removed on save.
                <button
                  type="button"
                  onClick={() => setRemoveImage(false)}
                  className="ml-1 underline hover:text-foreground"
                >
                  Undo
                </button>
              </p>
            )}
            <Input
              type="file"
              accept="image/*"
              {...register("image")}
              ref={(el) => {
                register("image").ref(el);
                fileInputRef.current = el;
              }}
            />
          </Field>

          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit">{editing ? "Save Exercise" : "Add Exercise"}</Button>
            <Button type="button" variant="outline" onClick={closeModal}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

