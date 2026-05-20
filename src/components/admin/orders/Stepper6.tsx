import { Card, CardContent, CardHeader, CardTitle } from "../../ui/card";

const SIX_STEPS = [
  "1. Send QR",
  "2. Call Buyer",
  "3. Reserve $ 💰",
  "4. Testing 🔬",
  "5. LC Issued 🏦",
  "6. Release ✅",
];

export interface Stepper6Props {
  activeStep: number;
  onStepChange?: (step: number) => void;
  /** Override step labels (e.g. sell flow). */
  stepLabels?: string[];
}

export function Stepper6({ activeStep, onStepChange, stepLabels }: Stepper6Props) {
  const labels = stepLabels && stepLabels.length > 0 ? stepLabels : SIX_STEPS;
  const totalSteps = labels.length;
  return (
    <Card className="border border-[#A855F7]/20 bg-slate-50/50 dark:bg-slate-900/30">
      <CardHeader className="py-3 px-4">
        <CardTitle className="text-sm font-medium text-[#A855F7]">
          Step {Math.min(activeStep, totalSteps)}/{totalSteps}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 px-4 pb-4">
        <div className="flex items-center justify-between gap-2 overflow-x-auto pb-2">
          {labels.map((label, index) => {
            const stepNum = index + 1;
            const isCompleted =
              stepNum < activeStep || (activeStep >= totalSteps && stepNum === activeStep);
            const isActive = stepNum === activeStep && !isCompleted;
            return (
              <div
                key={stepNum}
                className="flex flex-col items-center min-w-[100px] flex-shrink-0"
              >
                <button
                  type="button"
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-bold border-2 border-slate-900 dark:border-slate-200 shadow-lg transition-all ${
                    stepNum <= activeStep ? "cursor-pointer" : "cursor-default"
                  } ${
                    isActive
                      ? "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 scale-110 ring-2 ring-[#A855F7] ring-offset-2 ring-offset-white dark:ring-offset-slate-900"
                      : isCompleted
                        ? "bg-emerald-500 text-white shadow-emerald-500/50 hover:opacity-90"
                        : "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-600 hover:ring-2 hover:ring-[#A855F7]/50"
                  }`}
                  onClick={() => stepNum <= activeStep && onStepChange?.(stepNum)}
                >
                  <span className={isActive ? "text-slate-800 dark:text-slate-200" : isCompleted ? "text-white" : "text-slate-800 dark:text-slate-200"}>
                    {isCompleted ? "✓" : stepNum}
                  </span>
                </button>
                <div className="text-xs font-semibold mt-2 text-center px-0.5 leading-tight text-black dark:text-slate-100">
                  {label}
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
