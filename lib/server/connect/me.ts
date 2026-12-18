import "server-only"
import { cache } from "react"
import type { Me } from "@/lib/connect/types"
import { ResearchError, tryUser } from "../research/db"

/** The signed-in person's own side of Connect; null for guests, suspended accounts, and while the database can't be reached. */
export const loadMe = cache(() =>
  tryUser<Me | null>("connect_me").catch((error) => {
    // Signed out in the meantime: the middleware leads to /login on the next request.
    if (error instanceof ResearchError && error.needs === "sign-in") return null
    throw error
  }),
)
