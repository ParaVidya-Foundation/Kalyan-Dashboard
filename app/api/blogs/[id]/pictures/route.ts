import { addPictureRoute } from "@/lib/server/blog/routes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export const POST = addPictureRoute("blog")
