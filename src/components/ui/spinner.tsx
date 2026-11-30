import { Loading02 } from "@untitledui/icons";

import { cn } from "@/lib/ui/utils";

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <Loading02
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  );
}

export { Spinner };
