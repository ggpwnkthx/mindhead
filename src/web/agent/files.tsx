/** The workspace's files: the tree, and one of them. Where there is no room for both, one after the other. */

import { ChevronLeft } from "lucide-react";
import { useMemo } from "react";
import { FileTab, FileTree } from "../files.tsx";
import { openTab } from "../nav.ts";
import { placeIn, workspacePath } from "../route.ts";
import { Empty } from "../ui.tsx";
import type { TabProps } from "./kit.ts";
import "./files.css";

export function AgentFiles({ w, rest, visit }: TabProps) {
  const { path, line } = placeIn(rest) ?? {};
  // A new object each time somebody is sent there, so that the same line comes into view again.
  const place = useMemo(() => (path ? { path, line } : undefined), [path, line, visit]);
  return (
    <div className={`agent-files ${place ? "open" : ""}`}>
      <div className="files-split">
        <div className="panel-body"><FileTree key={w.id} w={w} open={(path) => openTab(w.id, { tab: "file", path })} current={path} /></div>
        <div className="files-one">
          {place ? (
            <>
              <a className="btn ghost files-back" href={`#${workspacePath(w.id, "files")}`}><ChevronLeft />All files</a>
              <FileTab key={`${w.id} ${place.path}`} w={w} path={place.path} place={place} shown />
            </>
          ) : <Empty title="No file is open">Pick one in the tree to read or change it.</Empty>}
        </div>
      </div>
    </div>
  );
}
