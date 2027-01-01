import { createPilotHandler } from '@/server/pilot-interest.mjs'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const handler = createPilotHandler()
export function GET(req: Request) { return handler.get(req) }
export function POST(req: Request) { return handler.post(req) }
