import { z } from "zod"
import { KINDS } from "@/lib/connect/types"

export const joinSchema = z.object({ name: z.string().trim().min(2, "Please enter your name.").max(100), kind: z.enum(Object.keys(KINDS) as [keyof typeof KINDS]) })
