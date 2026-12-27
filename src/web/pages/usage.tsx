/** The Usage page: how full each plan is. What is in it is in usage.tsx, since Overview and the logins page show parts of it too. */

import { RefreshCw } from "lucide-react";
import { Act, Header, Level, Page } from "../ui.tsx";
import { askUsage, Usage, useUsageWait } from "../usage.tsx";
import "./usage.css";

export function UsagePage() {
  // A part of its own, so that the keyboard starts up here and not at the first link of the text, which is at its end.
  return <Level className="usage-page" header={<Header title="Usage"><div data-part="actions"><AskAgain /></div></Header>}><Page><Usage /></Page></Level>;
}

export function AskAgain() {
  const wait = useUsageWait();
  return <span className="ask-again" data-tip={wait} tabIndex={wait ? 0 : undefined} aria-label={wait}>
    <Act icon={RefreshCw} disabled={!!wait} run={() => askUsage()}>Ask again</Act>
  </span>;
}
