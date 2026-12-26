/** The workspace's files: the tree, and one of them. On a phone one after the other. */

import { ChevronLeft } from "lucide-react";
import { useMemo } from "react";
import { FileTab, FileTree } from "../files.tsx";
import { openTab } from "../nav.ts";
import { placeIn, workspacePath } from "../route.ts";
import { useNarrow } from "../store.ts";
import { Empty } from "../ui.tsx";
import type { TabProps } from "./kit.ts";
import "./files.css";

export function AgentFiles({ w, rest, visit }: TabProps) {
  const narrow = useNarrow();
  const { path, line } = placeIn(rest) ?? {};
  // A new object each time somebody is sent there, so that the same line comes into view again.
  const place = useMemo(() => (path ? { path, line } : undefined), [path, line, visit]);
  const file = place && <FileTab key={place.path} w={w} path={place.path} place={place} shown />;
  const tree = <div className="panel-body"><FileTree w={w} open={(path) => openTab(w.id, { tab: "file", path })} current={path} /></div>;
  if (narrow) return file ? <div className="agent-files"><div><a className="btn ghost" href={`#${workspacePath(w.id, "files")}`}><ChevronLeft />All files</a></div>{file}</div> : tree;
  return <div className="agent-files">{tree}{file ?? <Empty title="No file is open">Pick one at the left to read or change it.</Empty>}</div>;
}
