import * as React from "react"
import { cn } from "cn"

/**
 * The look of a plain `<select>`: at least 44 px tall on phones, the compact desktop height from
 * `sm:` up. Use it as `className={nativeSelectClass}` on an existing `<select>`, or use
 * `NativeSelect` below.
 */
export const nativeSelectClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive sm:h-9 sm:text-sm dark:bg-input/30"

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return <select data-slot="native-select" className={cn(nativeSelectClass, className)} {...props} />
}

export { NativeSelect }
