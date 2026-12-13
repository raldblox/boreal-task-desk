import { ViewTransition } from "react";

/*
 * Between pages inside the app: the template is made anew for each page, so a navigation (a
 * <Link>, router.push) lets the old page leave quickly and the new one rise in (globals.css,
 * "Between pages"). The header, the night and the footer sit outside it and hold still. Updates
 * within a page (a form, a filter, a stream arriving) don't animate: `default="none"`.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      {children}
    </ViewTransition>
  );
}
