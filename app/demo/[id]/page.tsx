import { DemoTicket } from "../../../components/demo_screens";
import { savedQuestions } from "../../../lib/app/demo_questions";
import { DEMO } from "../../../lib/app/demo";

export const dynamicParams = false;
export const generateStaticParams = () => DEMO.map(({ id }) => ({ id }));

export default async function DemoTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { draft, photos } = DEMO.find((d) => d.id === id)!;
  return <DemoTicket draft={draft} photos={photos} saved={savedQuestions(id)} />;
}
