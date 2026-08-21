import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Dumbbell, Pencil, Play, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { useState } from "react";
import { db, deletePlan, type Exercise, type PlanExercise } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { Badge } from "@/components/ui/badge";

type PlanExerciseWithDetails = PlanExercise & { exercise?: Exercise };

function ExerciseList({ planId }: { planId: number }) {
  const items = useLiveQuery<PlanExerciseWithDetails[]>(async () => {
    const planExercises = await db.planExercises.where("planId").equals(planId).sortBy("order");
    const exercises = await db.exercises.bulkGet(planExercises.map((pe) => pe.exerciseId));
    return planExercises.map((pe, i) => ({ ...pe, exercise: exercises[i] ?? undefined }));
  }, [planId]);

  if (!items) {
    return (
      <div className="flex justify-center py-4">
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <p className="py-3 text-center text-sm text-muted-foreground">No exercises added yet.</p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {items.map((item, index) => (
        <li key={item.id} className="flex items-center gap-3 py-2.5 px-1">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
            {index + 1}
          </span>
          <div className="flex-1 min-w-0">
            <p className="truncate text-sm font-medium leading-tight">
              {item.exercise?.name ?? "Unknown Exercise"}
            </p>
            <p className="text-xs text-muted-foreground">
              {item.exercise?.targetMuscle && (
                <span className="mr-2">{item.exercise.targetMuscle}</span>
              )}
              {item.exercise?.category && (
                <span className="text-muted-foreground/70">{item.exercise.category}</span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1">
            <Badge variant="secondary" className="text-xs px-1.5 py-0">
              {item.sets} sets
            </Badge>
            {item.reps != null && (
              <Badge variant="outline" className="text-xs px-1.5 py-0">
                {item.reps} reps
              </Badge>
            )}
            {item.duration != null && (
              <Badge variant="outline" className="text-xs px-1.5 py-0">
                {item.duration}s
              </Badge>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Plans() {
  const plans = useLiveQuery(() => db.workoutPlans.orderBy("updatedAt").reverse().toArray(), []);
  const [expandedPlanId, setExpandedPlanId] = useState<number | null>(null);

  async function handleDelete(planId: number) {
    if (!window.confirm("Delete this plan and its exercise setup?")) return;
    if (expandedPlanId === planId) setExpandedPlanId(null);
    await deletePlan(planId);
    toast.success("Plan deleted");
  }

  function toggleExpand(planId: number) {
    setExpandedPlanId((prev) => (prev === planId ? null : planId));
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black">Workout Plans</h2>
          <p className="text-sm text-muted-foreground">Build repeatable workouts from your exercise library.</p>
        </div>
        <Button asChild>
          <Link to="/plans/new">
            <Plus className="h-4 w-4" />
            New
          </Link>
        </Button>
      </div>

      {plans?.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {plans.map((plan) => {
            const isExpanded = expandedPlanId === plan.id;
            return (
              <Card key={plan.id} className="overflow-hidden">
                <CardHeader>
                  <CardTitle>{plan.name}</CardTitle>
                  <p className="text-sm text-muted-foreground">{plan.description || "No description"}</p>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex gap-2 text-sm font-semibold text-muted-foreground">
                    <span>{plan.difficulty}</span>
                    <span>{plan.estimatedTime || 1} min</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button asChild>
                      <Link to={`/workout/${plan.id}`}>
                        <Play className="h-4 w-4" />
                        Start
                      </Link>
                    </Button>
                    <Button variant="outline" asChild>
                      <Link to={`/plans/${plan.id}`}>
                        <Pencil className="h-4 w-4" />
                        Edit
                      </Link>
                    </Button>
                    <Button variant="destructive" size="icon" onClick={() => plan.id && void handleDelete(plan.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Expansion toggle */}
                  <button
                    onClick={() => plan.id && toggleExpand(plan.id)}
                    className="flex w-full items-center justify-between rounded-md border border-border/60 bg-muted/40 px-3 py-2 text-sm font-medium transition-colors hover:bg-muted/70"
                    aria-expanded={isExpanded}
                  >
                    <span className="flex items-center gap-2">
                      <Dumbbell className="h-3.5 w-3.5 text-primary" />
                      View Exercises
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                  </button>

                  {/* Expanded exercise list */}
                  {isExpanded && plan.id && (
                    <div className="rounded-md border border-border/60 bg-muted/20 px-2">
                      <ExerciseList planId={plan.id} />
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No plans yet" body="Create a plan once your first exercises are in the library." />
      )}
    </div>
  );
}
