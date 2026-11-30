import { Button } from "@/components/ui";
import { isFileAnswer, type RaStageAnswerValue } from "@/lib/ra-stages/types";

/** Read-only rendering of a stored answer, including uploaded files. */
export function SubmittedAnswer({ value }: { value: RaStageAnswerValue }) {
  if (isFileAnswer(value)) {
    return (
      <div className="flex flex-wrap gap-x-3 gap-y-1 pl-5 text-sm">
        {value.map((f) => (
          <Button
            key={f.url || f.fileName}
            variant="link"
            href={f.url}
            target="_blank"
            rel="noreferrer"
            className="h-auto p-0"
          >
            {f.fileName}
          </Button>
        ))}
      </div>
    );
  }
  return (
    <p className="text-muted-foreground pl-5 text-sm">
      {Array.isArray(value) ? value.join(", ") : (value ?? "—")}
    </p>
  );
}
