/** The demo photos and voice, the app icon and the share image, copied from data/samples/demo/ into the build as fixed files. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const dynamic = "force-static";
export const dynamicParams = false;

const DIR = join(process.cwd(), "data/samples/demo");
const TYPE: Record<string, string> = { jpg: "image/jpeg", png: "image/png", m4a: "audio/mp4" };
const type = (name: string) => TYPE[name.split(".").pop()!];

export const generateStaticParams = () => readdirSync(DIR).filter(type).map((name) => ({ name }));

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }): Promise<Response> {
  const { name } = await params;
  return new Response(readFileSync(join(DIR, name)), { headers: { "Content-Type": type(name)! } });
}
