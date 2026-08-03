import dayjs from "dayjs";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { formatSeconds } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function Stats() {
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const weekStart = dayjs().startOf("week");
  const days = Array.from({ length: 7 }, (_, index) => weekStart.add(index, "day"));
  const weekly = days.map((day) => {
    const daySessions = (sessions ?? []).filter((session) => dayjs(session.date).isSame(day, "day"));
    return {
      label: day.format("ddd"),
      count: daySessions.length,
      duration: daySessions.reduce((sum, session) => sum + session.duration, 0)
    };
  });
  const maxDuration = Math.max(...weekly.map((day) => day.duration), 1);
  const totalCount = weekly.reduce((sum, day) => sum + day.count, 0);
  const totalTime = weekly.reduce((sum, day) => sum + day.duration, 0);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-black">Stats</h2>
        <p className="text-sm text-muted-foreground">Simple weekly activity from local workout history.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="p-5">
            <p className="text-3xl font-black">{totalCount}</p>
            <p className="text-sm font-semibold text-muted-foreground">workouts this week</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-3xl font-black">{formatSeconds(totalTime)}</p>
            <p className="text-sm font-semibold text-muted-foreground">total time this week</p>
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Weekly Time</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-56 items-end gap-2">
            {weekly.map((day) => (
              <div key={day.label} className="flex flex-1 flex-col items-center gap-2">
                <div className="flex h-44 w-full items-end rounded-md bg-muted p-1">
                  <div
                    className="w-full rounded-sm bg-primary transition-all"
                    style={{ height: `${Math.max(6, (day.duration / maxDuration) * 100)}%` }}
                  />
                </div>
                <div className="text-center">
                  <p className="text-xs font-bold">{day.label}</p>
                  <p className="text-[0.65rem] text-muted-foreground">{day.count}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
