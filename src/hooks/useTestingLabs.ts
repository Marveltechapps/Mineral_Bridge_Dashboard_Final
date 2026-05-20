import { useState, useEffect } from "react";
import { fetchTestingLabs } from "../lib/dashboardApi";

const FALLBACK_LABS = [
  { value: "sgs-mumbai", label: "SGS Mumbai" },
  { value: "sgs-chennai", label: "SGS Chennai" },
  { value: "sgs-ghana", label: "SGS Ghana" },
  { value: "bureau-veritas", label: "Bureau Veritas" },
  { value: "deloitte", label: "Deloitte Labs" },
];

export function useTestingLabs(): { labs: { value: string; label: string }[]; loading: boolean } {
  const [labs, setLabs] = useState<{ value: string; label: string }[]>(FALLBACK_LABS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchTestingLabs()
      .then((list) => {
        if (cancelled) return;
        if (Array.isArray(list) && list.length > 0) {
          setLabs(
            list.map((lab) => ({
              value: lab.id,
              label: lab.name || lab.id,
            }))
          );
        }
      })
      .catch(() => {
        // keep fallback
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { labs, loading };
}
