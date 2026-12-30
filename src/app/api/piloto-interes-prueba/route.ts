import { createPilotMailHandler } from "@/lib/pilot-mail-preview.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handler = createPilotMailHandler();

export function GET() { return handler.get(); }
export function POST(request: Request) { return handler.post(request); }
