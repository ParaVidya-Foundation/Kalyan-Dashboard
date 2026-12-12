import { Skeleton } from "@/components/ui/skeleton"

export default function Loading() {
  return (
    <div role="status" aria-label="Loading your profile" className="mx-auto w-full max-w-[1100px] space-y-6 px-4 py-10 sm:px-6">
      <Skeleton className="h-10 w-40 rounded-xl" />
      <Skeleton className="h-64 w-full rounded-3xl" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-56 rounded-3xl" />
        <Skeleton className="h-56 rounded-3xl" />
      </div>
    </div>
  )
}
