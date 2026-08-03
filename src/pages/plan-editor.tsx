import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import { GripVertical, Plus, Save, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/form";
import { db, getPlanWithExercises, reorderPlanExercises, type Difficulty, type PlanExercise } from "@/lib/db";
import { fileToBlob } from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";

type PlanForm = {
  name: string;
  description: string;
  difficulty: Difficulty;
  estimatedTime: number;
  coverImage?: FileList;
};

const defaults: PlanForm = {
  name: "",
  description: "",
  difficulty: "Beginner",
  estimatedTime: 30,
  coverImage: undefined
};

export function PlanEditor() {
  const { planId } = useParams();
  const numericPlanId = planId ? Number(planId) : undefined;
  const navigate = useNavigate();
  const { register, handleSubmit, reset } = useForm<PlanForm>({ defaultValues: defaults });
  const plan = useLiveQuery(
    () => (numericPlanId ? getPlanWithExercises(numericPlanId) : Promise.resolve(undefined)),
    [numericPlanId]
  );
  const exercises = useLiveQuery(() => db.exercises.filter((exercise) => !exercise.isArchived).toArray(), []);

  useEffect(() => {
    if (!plan) {
      reset(defaults);
      return;
    }
    reset({
      name: plan.name,
      description: plan.description,
      difficulty: plan.difficulty,
      estimatedTime: plan.estimatedTime,
      coverImage: undefined
    });
  }, [plan, reset]);

  async function savePlan(values: PlanForm) {
    const now = new Date().toISOString();
    const coverImage = fileToBlob(values.coverImage);
    if (numericPlanId && plan) {
      await db.workoutPlans.update(numericPlanId, {
        name: values.name.trim(),
        description: values.description.trim(),
        difficulty: values.difficulty,
        estimatedTime: Number(values.estimatedTime) || 1,
        coverImage: coverImage ?? plan.coverImage,
        updatedAt: now
      });
      toast.success("Plan saved");
      return;
    }

    const id = await db.workoutPlans.add({
      name: values.name.trim(),
      description: values.description.trim(),
      difficulty: values.difficulty,
      estimatedTime: Number(values.estimatedTime) || 1,
      coverImage,
      createdAt: now,
      updatedAt: now
    });
    toast.success("Plan created");
    navigate(`/plans/${id}`);
  }

  async function addExercise(exerciseId: number) {
    if (!numericPlanId) {
      toast.error("Save the plan first");
      return;
    }
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) return;
    const order = plan?.exercises.length ?? 0;
    await db.planExercises.add({
      planId: numericPlanId,
      exerciseId,
      order,
      sets: exercise.defaultSets,
      reps: exercise.defaultReps,
      duration: exercise.defaultDuration,
      rest: exercise.defaultRest,
      weight: undefined,
      notes: ""
    });
    await db.workoutPlans.update(numericPlanId, { updatedAt: new Date().toISOString() });
  }

  async function updatePlanExercise(id: number | undefined, updates: Partial<PlanExercise>) {
    if (!id) return;
    await db.planExercises.update(id, updates);
    if (numericPlanId) await db.workoutPlans.update(numericPlanId, { updatedAt: new Date().toISOString() });
  }

  async function removePlanExercise(id?: number) {
    if (!id || !numericPlanId) return;
    await db.planExercises.delete(id);
    const remaining = await db.planExercises.where("planId").equals(numericPlanId).sortBy("order");
    await reorderPlanExercises(numericPlanId, remaining.map((item) => item.id!).filter(Boolean));
  }

  async function onDragEnd(result: DropResult) {
    if (!result.destination || !numericPlanId || !plan) return;
    const items = [...plan.exercises];
    const [moved] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, moved);
    await reorderPlanExercises(numericPlanId, items.map((item) => item.id!).filter(Boolean));
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">{numericPlanId ? "Edit Plan" : "New Plan"}</h2>
          <p className="text-sm text-muted-foreground">Add exercises, reorder them, and tune the targets.</p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/plans">Plans</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Plan Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(savePlan)} className="grid gap-4 sm:grid-cols-2">
            <Field>
              <Label>Name</Label>
              <Input {...register("name", { required: true })} placeholder="Upper Body Strength" />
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
              <Label>Estimated minutes</Label>
              <Input type="number" min={1} {...register("estimatedTime", { valueAsNumber: true, required: true })} />
            </Field>
            <Field>
              <Label>Cover image</Label>
              <Input type="file" accept="image/*" {...register("coverImage")} />
            </Field>
            <Field className="sm:col-span-2">
              <Label>Description</Label>
              <Textarea {...register("description")} placeholder="Focus, pacing, and equipment notes." />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit">
                <Save className="h-4 w-4" />
                Save Plan
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {numericPlanId && (
        <Card>
          <CardHeader>
            <CardTitle>Add From Library</CardTitle>
          </CardHeader>
          <CardContent>
            {exercises?.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {exercises.map((exercise) => (
                  <button
                    key={exercise.id}
                    type="button"
                    onClick={() => exercise.id && void addExercise(exercise.id)}
                    className="flex items-center justify-between rounded-md border bg-background p-3 text-left transition hover:bg-accent"
                  >
                    <span>
                      <span className="block font-semibold">{exercise.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {exercise.category} • {exercise.equipment}
                      </span>
                    </span>
                    <Plus className="h-4 w-4" />
                  </button>
                ))}
              </div>
            ) : (
              <EmptyState title="Library is empty" body="Add exercises before building a workout plan." />
            )}
          </CardContent>
        </Card>
      )}

      {numericPlanId && (
        <section className="space-y-3">
          <h3 className="text-lg font-bold">Plan Exercises</h3>
          {plan?.exercises.length ? (
            <DragDropContext onDragEnd={(result) => void onDragEnd(result)}>
              <Droppable droppableId="plan-exercises">
                {(provided) => (
                  <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-3">
                    {plan.exercises.map((item, index) => (
                      <Draggable key={item.id} draggableId={String(item.id)} index={index}>
                        {(dragProvided) => (
                          <Card
                            ref={dragProvided.innerRef}
                            {...dragProvided.draggableProps}
                            className="shadow-sm"
                          >
                            <CardContent className="space-y-4 p-4">
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  aria-label="Drag exercise"
                                  className="mt-1 rounded-md p-2 text-muted-foreground hover:bg-muted"
                                  {...dragProvided.dragHandleProps}
                                >
                                  <GripVertical className="h-4 w-4" />
                                </button>
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold">{item.exercise?.name ?? "Archived exercise"}</p>
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    <Badge>{item.exercise?.category ?? "Missing"}</Badge>
                                    <Badge>{item.exercise?.targetMuscle ?? "No muscle"}</Badge>
                                  </div>
                                </div>
                                <Button variant="ghost" size="icon" onClick={() => void removePlanExercise(item.id)}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                                <Field>
                                  <Label>Sets</Label>
                                  <Input
                                    type="number"
                                    min={1}
                                    value={item.sets}
                                    onChange={(event) =>
                                      void updatePlanExercise(item.id, { sets: Number(event.target.value) || 1 })
                                    }
                                  />
                                </Field>
                                <Field>
                                  <Label>Reps</Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    value={item.reps ?? ""}
                                    onChange={(event) =>
                                      void updatePlanExercise(item.id, {
                                        reps: event.target.value ? Number(event.target.value) : undefined
                                      })
                                    }
                                  />
                                </Field>
                                <Field>
                                  <Label>Duration</Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    value={item.duration ?? ""}
                                    onChange={(event) =>
                                      void updatePlanExercise(item.id, {
                                        duration: event.target.value ? Number(event.target.value) : undefined
                                      })
                                    }
                                  />
                                </Field>
                                <Field>
                                  <Label>Rest</Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    value={item.rest}
                                    onChange={(event) =>
                                      void updatePlanExercise(item.id, { rest: Number(event.target.value) || 0 })
                                    }
                                  />
                                </Field>
                                <Field>
                                  <Label>Weight</Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    value={item.weight ?? ""}
                                    onChange={(event) =>
                                      void updatePlanExercise(item.id, {
                                        weight: event.target.value ? Number(event.target.value) : undefined
                                      })
                                    }
                                  />
                                </Field>
                                <Field className="col-span-2 sm:col-span-5">
                                  <Label>Notes</Label>
                                  <Input
                                    value={item.notes}
                                    onChange={(event) => void updatePlanExercise(item.id, { notes: event.target.value })}
                                  />
                                </Field>
                              </div>
                            </CardContent>
                          </Card>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
          ) : (
            <EmptyState title="No exercises in this plan" body="Add exercises from the library above." />
          )}
        </section>
      )}
    </div>
  );
}
