"use client";
import { useEffect, useState } from "react";
import { todayInIndia } from "../lib/app/result";

/** Null until the page is running in the browser. Refreshed when the person comes back to the app. */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const update = () => setToday(todayInIndia());
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  return today;
}
