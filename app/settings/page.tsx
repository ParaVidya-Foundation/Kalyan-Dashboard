import { notFound } from "next/navigation"
import { AccountSettings } from "@/components/settings/account"
import { When } from "@/components/research/library/kit"
import { getAccount } from "@/lib/server/account"
import { loadSignIn } from "@/lib/server/settings"

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const [account, signIn, { email: news }] = await Promise.all([getAccount(), loadSignIn(), searchParams])
  if (!account || !signIn) notFound()
  return <AccountSettings name={account.name} username={account.username} memberSince={<When at={account.memberSince} />} email={signIn.email} newEmail={signIn.newEmail} hasPassword={signIn.hasPassword} providers={signIn.connected.map((c) => c.provider)} news={news} />
}
