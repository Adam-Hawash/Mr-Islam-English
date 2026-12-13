import { NextRequest, NextResponse } from 'next/server'
import { makeLibsqlClient, ensureSchema } from '@/lib/ensure-schema'
import { requireAdmin } from '@/lib/auth'

export async function GET(request: NextRequest) {
  // repairs/creates the schema — admin-only from now on
  const auth = await requireAdmin(request)
  if (auth instanceof NextResponse) return auth
  try {
    var client = makeLibsqlClient()
    if (!client) return NextResponse.json({ ok: false, error: 'DATABASE_URL not set' }, { status: 500 })

    var outcome = await ensureSchema(client, { force: true })

    try { await client.close() } catch (e) {}
    return NextResponse.json({ ok: true, missing: outcome.missing, results: outcome.results })
  } catch (error: any) {
    return NextResponse.json({ ok: false, error: error.message || String(error) }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  return GET(request)
}
