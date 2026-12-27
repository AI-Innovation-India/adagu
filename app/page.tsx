import { Home } from "../components/home";
import { exampleFigures } from "../lib/app/example";
import { agentReady } from "../lib/sarvam/agent";

/** The example is worked out when the site is built, so the phone gets four figures and not the sample files. The talk button is there only if the agent's settings were set at that time. */
export default function Page() {
  return <Home example={exampleFigures()} talk={agentReady()} />;
}
