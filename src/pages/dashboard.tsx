import dayjs from "dayjs";
import { useLiveQuery } from "dexie-react-hooks";
import { Link } from "react-router-dom";
import { Activity, Flame, Play, Timer } from "lucide-react";
import { db } from "@/lib/db";
import { formatSeconds } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

function getStreak(dates: string[]) {
  const days = Array.from(new Set(dates.map((date) => dayjs(date).format("YYYY-MM-DD")))).sort().reverse();
  if (!days.length) return 0;
  let cursor = dayjs().startOf("day");
  if (days[0] !== cursor.format("YYYY-MM-DD") && days[0] === cursor.subtract(1, "day").format("YYYY-MM-DD")) {
    cursor = cursor.subtract(1, "day");
  }
  let streak = 0;
  for (const day of days) {
    if (day === cursor.format("YYYY-MM-DD")) {
      streak += 1;
      cursor = cursor.subtract(1, "day");
    }
  }
  return streak;
}

export function Dashboard() {
  const sessions = useLiveQuery(() => db.sessions.orderBy("date").reverse().toArray(), []);
  const plans = useLiveQuery(() => db.workoutPlans.orderBy("updatedAt").reverse().toArray(), []);
  const latestSession = sessions?.[0];
  const lastPlan = latestSession ? plans?.find((plan) => plan.id === latestSession.planId) : undefined;
  const nextPlan = lastPlan ?? plans?.[0];
  const recent = sessions?.slice(0, 3) ?? [];
  const streak = getStreak(sessions?.map((session) => session.date) ?? []);

  return (
    <div className="space-y-5">
      <section className="rounded-lg bg-foreground p-5 text-background shadow-soft dark:bg-card dark:text-foreground">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-primary">Today</p>
            <h2 className="text-3xl font-black leading-tight">
              {nextPlan ? nextPlan.name : "Build your first plan"}
            </h2>
            <p className="max-w-xl text-sm opacity-80">
              {nextPlan
                ? `${nextPlan.difficulty} • ${nextPlan.estimatedTime || 1} min estimated`
                : "Create exercises, assemble them into a plan, and start tracking offline."}
            </p>
          </div>
          {nextPlan?.id ? (
            <Button asChild className="w-full sm:w-auto">
              <Link to={`/workout/${nextPlan.id}`}>
                <Play className="h-4 w-4" />
                Start
              </Link>
            </Button>
          ) : (
            <Button asChild className="w-full sm:w-auto">
              <Link to="/plans/new">Create Plan</Link>
            </Button>
          )}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Flame className="h-9 w-9 rounded-md bg-primary/10 p-2 text-primary" />
            <div>
              <p className="text-2xl font-black">{streak}</p>
              <p className="text-xs font-semibold text-muted-foreground">day streak</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Activity className="h-9 w-9 rounded-md bg-accent/30 p-2 text-foreground" />
            <div>
              <p className="text-2xl font-black">{sessions?.length ?? 0}</p>
              <p className="text-xs font-semibold text-muted-foreground">workouts logged</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Timer className="h-9 w-9 rounded-md bg-secondary p-2 text-foreground" />
            <div>
              <p className="text-2xl font-black">
                {formatSeconds((sessions ?? []).reduce((sum, session) => sum + session.duration, 0))}
              </p>
              <p className="text-xs font-semibold text-muted-foreground">total time</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">Recent Workouts</h2>
          <Link to="/history" className="text-sm font-semibold text-primary">
            View all
          </Link>
        </div>
        {recent.length ? (
          <div className="space-y-3">
            {recent.map((session) => (
              <Card key={session.id}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-semibold">{session.planName}</p>
                    <p className="text-sm text-muted-foreground">{dayjs(session.date).format("MMM D, YYYY h:mm A")}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold">{session.completionPercent}%</p>
                    <p className="text-sm text-muted-foreground">{formatSeconds(session.duration)}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState title="No workouts yet" body="Run a plan and your completed sessions will appear here." />
        )}
      </section>
    </div>
  );
}
