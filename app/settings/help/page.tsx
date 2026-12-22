import { notFound } from "next/navigation"
import { When } from "@/components/research/library/kit"
import { HelpSettings } from "@/components/settings/help"
import { getAccount } from "@/lib/server/account"

export default async function HelpPage() {
  const account = await getAccount()
  if (!account) notFound()
  return <HelpSettings accepted={account.termsAcceptedAt && <When at={account.termsAcceptedAt} />} />
}
