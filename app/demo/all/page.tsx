import { DemoFamily } from "../../../components/demo_screens";
import { demoTickets } from "../../../lib/app/demo";

export default function DemoAll() {
  return <DemoFamily tickets={demoTickets()} />;
}
