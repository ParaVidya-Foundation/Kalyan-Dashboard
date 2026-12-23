import { pictureRoute } from "@/lib/server/blog/routes"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export const GET = pictureRoute("blog")
