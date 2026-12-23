import { change, remove } from "@/lib/server/kundli-cloud"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ id: string }> }

/** One kundli of the signed-in user: change its details or folders, or delete it. */
export const PATCH = async (request: Request, { params }: Context) => change(request, (await params).id)
export const DELETE = async (request: Request, { params }: Context) => remove(request, (await params).id)
