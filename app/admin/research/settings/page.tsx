import { Heading } from "@/components/research/library/kit"
import { PolicyForm, SettingsForm } from "@/components/research/desk/settings-form"
import type { Policies, Settings } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function SettingsPage() {
  const [s, { policies }] = await Promise.all([asUser<Settings>("research_settings_read"), asUser<Policies>("research_policy_list")])
  return (
    <>
      <Heading title="Settings and policies" />
      <SettingsForm settings={s} scanner={!!process.env.RESEARCH_SCAN_URL} />
      {policies.map((p) => <PolicyForm key={p.slug} policy={p} />)}
    </>
  )
}
