import { Home } from "../components/home";
import { exampleFigures } from "../lib/app/example";

/** The example is worked out when the site is built, so the phone gets four figures and not the sample files. */
export default function Page() {
  return <Home example={exampleFigures()} />;
}
