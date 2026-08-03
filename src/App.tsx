import { useEffect } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, BarChart3, Dumbbell, History, Home, Settings as SettingsIcon, TrendingUp } from "lucide-react";
import { useAppStore } from "@/store/app-store";
import { Dashboard } from "@/pages/dashboard";
import { ExerciseLibrary } from "@/pages/exercise-library";
import { PlanEditor } from "@/pages/plan-editor";
import { Plans } from "@/pages/plans";
import { WorkoutPlayer } from "@/pages/workout-player";
import { WorkoutHistory } from "@/pages/workout-history";
import { Stats } from "@/pages/stats";
import { Settings } from "@/pages/settings";
import { Progress } from "@/pages/progress";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/", label: "Home", icon: Home },
  { to: "/exercises", label: "Library", icon: Dumbbell },
  { to: "/plans", label: "Plans", icon: Activity },
  { to: "/history", label: "History", icon: History },
  { to: "/stats", label: "Stats", icon: BarChart3 },
  { to: "/progress", label: "Progress", icon: TrendingUp },
  { to: "/settings", label: "Settings", icon: SettingsIcon }
];

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <motion.main
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18 }}
      className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 sm:px-6 lg:px-8"
    >
      {children}
    </motion.main>
  );
}

export default function App() {
  const hydrateSettings = useAppStore((state) => state.hydrateSettings);
  const location = useLocation();
  const isPlayer = location.pathname.startsWith("/workout/");

  useEffect(() => {
    void hydrateSettings();
  }, [hydrateSettings]);

  return (
    <div className="min-h-screen">
      {!isPlayer && (
        <header className="sticky top-0 z-20 border-b bg-background/88 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">PulsePlan</p>
              <h1 className="text-xl font-bold">Workout Planner</h1>
            </div>
          </div>
        </header>
      )}

      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<PageFrame><Dashboard /></PageFrame>} />
          <Route path="/exercises" element={<PageFrame><ExerciseLibrary /></PageFrame>} />
          <Route path="/plans" element={<PageFrame><Plans /></PageFrame>} />
          <Route path="/plans/new" element={<PageFrame><PlanEditor /></PageFrame>} />
          <Route path="/plans/:planId" element={<PageFrame><PlanEditor /></PageFrame>} />
          <Route path="/workout/:planId" element={<WorkoutPlayer />} />
          <Route path="/history" element={<PageFrame><WorkoutHistory /></PageFrame>} />
          <Route path="/stats" element={<PageFrame><Stats /></PageFrame>} />
          <Route path="/progress" element={<PageFrame><Progress /></PageFrame>} />
          <Route path="/settings" element={<PageFrame><Settings /></PageFrame>} />
        </Routes>
      </AnimatePresence>

      {!isPlayer && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/96 px-2 safe-bottom shadow-[0_-12px_30px_rgba(15,23,42,0.08)] backdrop-blur">
          <div className="mx-auto grid max-w-5xl grid-cols-7">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-16 flex-col items-center justify-center gap-1 rounded-md text-[0.68rem] font-semibold text-muted-foreground transition",
                    isActive && "text-primary"
                  )
                }
              >
                <item.icon className="h-5 w-5" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
