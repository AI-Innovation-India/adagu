import { DemoList } from "../../components/demo_screens";
import { DEMO } from "../../lib/app/demo";

export default function Demo() {
  return <DemoList documents={DEMO.map(({ id, kind, name, photos }) => ({ id, kind, name, photo: photos[0]! }))} />;
}
