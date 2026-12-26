import type { ReactNode } from "react";
import { DemoFrame } from "../../components/site";
import { savedVoices } from "../../lib/app/demo_questions";
import voice from "../../data/samples/demo/voice.json";
import other from "../../data/samples/demo/voice_other.json";

export default function DemoLayout({ children }: { children: ReactNode }) {
  return <DemoFrame voice={{ ...voice.files, ...other.files, ...savedVoices }}>{children}</DemoFrame>;
}
