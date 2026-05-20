import { cn } from "../ui/utils";

type UserEmailLinkProps = {
  email?: string | null;
  className?: string;
};

/** Clickable mailto for admin compose; outbound user mail still uses deliverUserMessage (Resend). */
export function UserEmailLink({ email, className }: UserEmailLinkProps) {
  const value = email?.trim();
  if (!value || value === "—") {
    return <span className={className}>—</span>;
  }
  return (
    <a
      href={`mailto:${encodeURIComponent(value)}`}
      className={cn("text-emerald-600 dark:text-emerald-400 hover:underline break-all", className)}
      onClick={(e) => e.stopPropagation()}
    >
      {value}
    </a>
  );
}
