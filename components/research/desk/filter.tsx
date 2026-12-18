import Link from "next/link"
import { btn } from "@/components/research/library/styles"

export const Filter = ({ path, views, view }: { path: string; views: [string, string][]; view: string }) => (
  <nav aria-label="Show" className="flex flex-wrap gap-2">
    {views.map(([k, text]) => <Link key={k} href={`${path}?show=${k}`} aria-current={k === view ? "page" : undefined} className={btn(k === view ? "primary" : "plain")}>{text}</Link>)}
  </nav>
)
