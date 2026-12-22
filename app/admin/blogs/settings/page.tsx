import { Rules } from "@/components/blogs/desk/forms"
import { Heading } from "@/components/research/library/kit"
import type { Overview, Settings } from "@/lib/blogs/types"
import { asUser } from "@/lib/server/research/db"

export default async function BlogSettingsPage() {
  const [settings, { files }] = await Promise.all([asUser<Settings>("blog_settings_get"), asUser<Overview>("blog_overview")])
  return <><Heading title="Rules" /><Rules settings={settings} files={files} /></>
}
