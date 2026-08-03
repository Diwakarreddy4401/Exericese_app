import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { Pencil, Play, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { db, deletePlan } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

export function Plans() {
  const plans = useLiveQuery(() => db.workoutPlans.orderBy("updatedAt").reverse().toArray(), []);

  async function handleDelete(planId: number) {
    if (!window.confirm("Delete this plan and its exercise setup?")) return;
    await deletePlan(planId);
    toast.success("Plan deleted");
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
          {plans.map((plan) => (
            <Card key={plan.id}>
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
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No plans yet" body="Create a plan once your first exercises are in the library." />
      )}
    </div>
  );
}
