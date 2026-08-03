import dayjs from "dayjs";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { formatSeconds } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";

export function WorkoutHistory() {
  const sessions = useLiveQuery(() => db.sessions.orderBy("date").reverse().toArray(), []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-black">History</h2>
        <p className="text-sm text-muted-foreground">Completed sessions saved locally on this device.</p>
      </div>
      {sessions?.length ? (
        <div className="space-y-3">
          {sessions.map((session) => (
            <Card key={session.id}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold">{session.planName}</p>
                    <p className="text-sm text-muted-foreground">{dayjs(session.date).format("dddd, MMM D, YYYY h:mm A")}</p>
                  </div>
                  <p className="rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary">
                    {session.completionPercent}%
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-md bg-muted p-2">
                    <p className="font-bold">{formatSeconds(session.duration)}</p>
                    <p className="text-xs text-muted-foreground">Duration</p>
                  </div>
                  <div className="rounded-md bg-muted p-2">
                    <p className="font-bold">{session.caloriesBurned}</p>
                    <p className="text-xs text-muted-foreground">Calories</p>
                  </div>
                  <div className="rounded-md bg-muted p-2">
                    <p className="font-bold">{session.completedExercises.length}</p>
                    <p className="text-xs text-muted-foreground">Completed</p>
                  </div>
                </div>
                {session.notes && <p className="text-sm text-muted-foreground">{session.notes}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState title="No sessions logged" body="Finish a workout player session to create history." />
      )}
    </div>
  );
}
