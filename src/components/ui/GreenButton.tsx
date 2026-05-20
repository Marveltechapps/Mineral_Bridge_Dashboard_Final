import * as React from "react";
import { Button as UiButton } from "./button";
import { cn } from "./utils";

/**
 * Forces emerald/green background for improved visibility in admin modules.
 * Preserves the passed `variant` so components like Radix dropdown triggers
 * keep their expected styling/behavior, while the background remains green.
 */
export const GreenButton = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<typeof UiButton>
>(({ className, variant, ...props }, ref) => {
  return (
    <UiButton
      {...props}
      ref={ref}
      variant={variant}
      className={cn(
        className,
        "bg-emerald-600 hover:bg-emerald-700 text-white border-none",
        "dark:bg-emerald-500 dark:hover:bg-emerald-600"
      )}
    />
  );
});

GreenButton.displayName = "GreenButton";

