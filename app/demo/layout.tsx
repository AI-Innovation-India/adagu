import type { ReactNode } from "react";
import { DemoFrame } from "../../components/site";
import voice from "../../data/samples/demo/voice.json";

export default function DemoLayout({ children }: { children: ReactNode }) {
  return <DemoFrame voice={voice.files}>{children}</DemoFrame>;
}
