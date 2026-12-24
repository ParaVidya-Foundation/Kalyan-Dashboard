import { cache } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { BadgeCheck, Download } from "lucide-react"
import { PlexFonts } from "@/components/layout/plex-fonts"
import { Pill, Section, Unavailable, When } from "@/components/research/library/kit"
import { BookmarkButton, CiteButton, ReportButton, ShareButton } from "@/components/research/library/paper-actions"
import { PaperCard, Retracted } from "@/components/research/library/paper-card"
import { PaperHead, Reader } from "@/components/research/library/reader"
import { btn, CARD, LINK, MAIN } from "@/components/research/library/styles"
import { T } from "@/lib/i18n"
import { isSample, sampleText } from "@/lib/research/samples"
import { pageOf, searchHref } from "@/lib/research/search"
import { LICENCES, METHOD_FIELDS, NOTICES, paperHref, personHref, RESEARCH_TYPES, type ArchivedPaper, type Facets, type MethodField, type Paper } from "@/lib/research/types"
import { getMe, tryUser } from "@/lib/server/research/db"
import { SITE_URL } from "@/lib/site"

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string; v?: string }> }
export const dynamic = "force-dynamic"

const load = cache(async (slug: string) => {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) notFound()
  return tryUser<Paper | ArchivedPaper | null>("research_paper", { p_slug: slug })
})
const short = (text: string) => (text.length > 160 ? `${text.slice(0, 157).trimEnd()}…` : text)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const p = await load(slug)
  if (!p) return { title: "Research paper", robots: { index: false } }
  if (p.archived) return { title: `Archived: ${p.title}`, robots: { index: false } }
  const url = `${SITE_URL}${paperHref(slug)}`
  const description = short(p.abstract.replace(/\s+/g, " "))
  if (isSample(slug)) return { title: `Example: ${p.title}`, robots: { index: false } }
  return {
    title: p.retracted ? `Retracted: ${p.title}` : p.title,
    description,
    keywords: p.keywords,
    authors: p.authors.map((a) => ({ name: a.name })),
    alternates: { canonical: paperHref(slug) },
    openGraph: { type: "article", url, title: p.title, description, publishedTime: p.publishedAt, modifiedTime: p.updatedAt, authors: p.authors.map((a) => a.name) },
    twitter: { card: "summary", title: p.title, description },
    // Read by Google Scholar and reference managers such as Zotero. No citation_pdf_url: the file isn't public.
    other: {
      citation_title: p.title,
      citation_author: p.authors.map((a) => a.name),
      citation_publication_date: p.publishedAt.slice(0, 10).replaceAll("-", "/"),
      citation_publisher: "KALYAN Research",
      citation_language: p.language,
      citation_abstract_html_url: url,
      ...(p.keywords.length ? { citation_keywords: p.keywords.join("; ") } : {}),
    },
  }
}

const jsonLd = (p: Paper) =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ScholarlyArticle",
    headline: p.title,
    abstract: p.abstract,
    url: `${SITE_URL}${paperHref(p.slug)}`,
    datePublished: p.publishedAt,
    dateModified: p.updatedAt,
    version: p.version,
    inLanguage: p.language,
    keywords: p.keywords,
    license: LICENCES[p.licence].url ?? undefined,
    pagination: `1-${p.pages}`,
    author: p.authors.map((a) => ({ "@type": "Person", name: a.name, ...(a.affiliation ? { affiliation: { "@type": "Organization", name: a.affiliation } } : {}), ...(a.orcid ? { sameAs: `https://orcid.org/${a.orcid}` } : {}) })),
    publisher: { "@type": "Organization", name: "KALYAN Research", url: SITE_URL },
    isAccessibleForFree: true,
  }).replace(/</g, "\\u003c")

const PLATE = "rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
const CHIP = "rounded-full border border-stone-200 bg-white px-2.5 py-1 shadow-sm"
const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-xs font-medium text-stone-600"><T>{label}</T></dt>
    <dd className="mt-0.5 text-sm text-stone-900">{children}</dd>
  </div>
)

/** A file is downloaded by the browser; guests go to the sign-in page without a page load. */
function FileLink({ href, path, children }: { href: string | null; path: string; children: React.ReactNode }) {
  return href ? <a href={href} className={btn("plain")}>{children}</a> : <Link href={`/login?next=${encodeURIComponent(path)}`} className={btn("plain")}>{children}</Link>
}

export default async function PaperPage({ params, searchParams }: Props) {
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const [p, me, facets] = await Promise.all([load(slug), getMe(), tryUser<Facets>("research_facets").catch(() => null)])
  if (p === null) {
    // Null means "no such paper" when the library answers, and "no library" when it doesn't.
    if (facets) notFound()
    return <div className={MAIN}><Unavailable /></div>
  }
  const path = paperHref(slug)
  if (p.archived)
    return (
      <div className={MAIN}>
        <div className={`${CARD} max-w-3xl p-6 sm:p-10`}>
          <Pill><T>Archived</T></Pill>
          <h1 className="mt-4 font-playfair text-3xl font-semibold text-stone-900">{p.title}</h1>
          <p className="mt-2 text-stone-700">{p.authors.map((a) => a.name).join(", ")}</p>
          <p className="mt-6 text-stone-800"><T>This paper was published here and later removed. Its record stays, so that links and citations still lead somewhere.</T></p>
          {p.reason && <p className="mt-3 text-stone-800">{p.reason}</p>}
        </div>
      </div>
    )
  const sample = isSample(slug)
  const older = p.versions.find((v) => String(v.no) === query.v && v.no !== p.version)
  const names = Object.fromEntries(facets?.categories.map((c) => [c.slug, c.name]) ?? [])
  const tags = Object.fromEntries(facets?.tags.map((t) => [t.slug, t.name]) ?? [])
  const methods = Object.entries(METHOD_FIELDS).filter(([k]) => p.methodology[k as MethodField])
  const licence = LICENCES[p.licence]
  const citation = { title: p.title, authors: p.authors.map((a) => a.name), publishedAt: p.publishedAt, url: `${SITE_URL}${path}`, version: p.version, slug, language: p.language, keywords: p.keywords, abstract: p.abstract }
  const year = p.publishedAt.slice(0, 4)
  return (
    <div className={`${MAIN} max-w-[1320px]`}>
      <PlexFonts />
      <nav aria-label="Breadcrumb" className="text-sm"><Link href="/research/research-papers" className={LINK}><T>Research papers</T></Link></nav>
      {sample ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">This is a placeholder paper by a made-up author. It shows how a published paper looks.</p>
      ) : (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(p) }} />
      )}
      {p.corrections.length > 0 && (
        <section aria-label="Notices" className="space-y-3">
          {p.corrections.map((c, i) => (
            <div key={i} className={`rounded-2xl border p-4 sm:p-5 ${c.kind === "retraction" ? "border-red-300 bg-red-50 text-red-950" : "border-amber-300 bg-amber-50 text-amber-950"}`}>
              <p className="text-sm font-semibold"><T>{NOTICES[c.kind]}</T>, <When at={c.createdAt} /></p>
              <p className="mt-1 whitespace-pre-line">{c.body}</p>
            </div>
          ))}
        </section>
      )}

      <div className="grid items-start gap-8 lg:grid-cols-[22.5rem_minmax(0,1fr)]">
        <div className="space-y-6">
          <header className={`${PLATE} font-ibm-plex-mono`}>
            <h1 className="break-words text-2xl font-bold leading-relaxed tracking-tight text-stone-900">{p.title}</h1>
            <div className="mt-3 text-sm text-stone-600"><T>By</T> {p.authors.map((a, i) => <span key={i}>{i > 0 && ", "}{a.profile ? <Link href={personHref(a.profile)} className="font-semibold text-stone-900 hover:underline">{a.name}</Link> : <b className="font-semibold text-stone-900">{a.name}</b>}</span>)}</div>
            <hr className="my-5 border-stone-200" />
            <h2 className="text-sm font-semibold text-stone-900"><T>Abstract</T></h2>
            <p className="mt-3 max-h-72 overflow-y-auto whitespace-pre-line text-[0.82rem] leading-[1.7] text-stone-700" tabIndex={0}>{p.abstract}</p>
            <ul className="mt-5 flex flex-wrap gap-2 text-xs text-stone-700">
              <li className={CHIP}>{year} · <T v={{ n: p.version }}>{"Version {n}"}</T></li>
              <li className={CHIP}>{sample ? "Placeholder" : p.peerReviewed ? <T>Peer reviewed</T> : <T>Not peer reviewed</T>}</li>
              <li className={CHIP}><T v={{ n: p.pages }}>{p.pages === 1 ? "1 page" : "{n} pages"}</T></li>
              <li className={CHIP}><T>{RESEARCH_TYPES[p.type]}</T></li>
              {p.retracted && <li><Retracted /></li>}
            </ul>
            <div className="mt-5 flex flex-wrap gap-2 font-inter [&_a]:min-h-10 [&_a]:rounded-xl [&_a]:px-4 [&_button]:min-h-10 [&_button]:rounded-xl [&_button]:px-4">
              {!sample && <CiteButton paper={citation} />}
              <ShareButton title={p.title} />
              {!sample && <BookmarkButton paper={p.id} on={p.bookmarked} signedIn={!!me} path={path} />}
              {p.downloadable && <FileLink href={me ? `/api/research/papers/${p.id}/file` : null} path={path}><Download aria-hidden /><T>Download PDF</T></FileLink>}
            </div>
          </header>

          <section className={`${PLATE} space-y-5 font-ibm-plex-mono`} aria-label="Authors">
            {p.authors.map((a, i) => (
              <div key={i} className="flex items-center gap-4">
                <span className="grid size-14 shrink-0 place-items-center rounded-full border border-stone-200 bg-amber-50 text-xl font-semibold text-amber-900" aria-hidden>{a.name.trim().charAt(0).toUpperCase()}</span>
                <div className="min-w-0 text-sm">
                  <p className="flex flex-wrap items-center gap-1.5 font-semibold text-stone-900">
                    {a.profile ? <Link href={personHref(a.profile)} className="hover:underline">{a.name}</Link> : a.name}
                    {a.verified && <span className="inline-flex text-emerald-700"><BadgeCheck className="size-4" aria-hidden /><span className="sr-only"><T>Identity checked</T></span></span>}
                  </p>
                  {a.affiliation && <p className="mt-0.5 text-stone-600">{a.affiliation}</p>}
                  <p className="mt-0.5 flex gap-3 text-xs">{a.profile && <Link href={personHref(a.profile)} className={LINK}><T>View profile</T></Link>}{a.orcid && <a href={`https://orcid.org/${a.orcid}`} rel="noopener" className={LINK}>ORCID</a>}</p>
                </div>
              </div>
            ))}
          </section>

          <dl className={`${CARD} space-y-4 p-5`}>
            <Fact label="Published"><When at={p.publishedAt} /></Fact>
            <Fact label="Review">
              {sample ? "Not reviewed: placeholder" : p.peerReviewed ? <T v={{ n: p.reviewCount }}>{"Peer reviewed: {n} independent reports"}</T> : <T>Checked by an editor. Not peer reviewed.</T>}
              <Link href="/research/policies#peer-review" className={`${LINK} mt-1 block`}><T>What this means</T></Link>
            </Fact>
            <Fact label="Licence">{licence.url ? <a href={licence.url} rel="license noopener" className={LINK}>{licence.name}</a> : <T>{licence.name}</T>}</Fact>
            <Fact label="Length"><T v={{ n: p.pages }}>{p.pages === 1 ? "1 page" : "{n} pages"}</T></Fact>
            <Fact label="Readers"><span title="Counted once per reader and day">{p.reads}</span></Fact>
            {p.categories.length > 0 && <Fact label="Subject"><ul className="space-y-1">{p.categories.map((c) => <li key={c}><Link href={searchHref({ category: c })} className={LINK}><T>{names[c] ?? c}</T></Link></li>)}</ul></Fact>}
            {p.tags.length > 0 && <Fact label="Tags"><ul className="flex flex-wrap gap-x-3 gap-y-1">{p.tags.map((t) => <li key={t}><Link href={searchHref({ tag: t })} className={LINK}>{tags[t] ?? t}</Link></li>)}</ul></Fact>}
          </dl>
          <div className={`${CARD} p-5`}>
            <h2 className="text-sm font-semibold text-stone-900"><T>Versions</T></h2>
            <ol className="mt-3 space-y-3 text-sm">
              {p.versions.map((v) => (
                <li key={v.no}>
                  <Link href={v.no === p.version ? `${path}#read` : `${path}?v=${v.no}#read`} className={LINK}><T v={{ n: v.no }}>{"Version {n}"}</T></Link> <span className="text-stone-600"><When at={v.publishedAt} /></span>
                  {v.peerReviewed && <span className="block text-xs text-emerald-800"><T>Peer reviewed</T></span>}
                  {v.note && <span className="block text-stone-700">{v.note}</span>}
                </li>
              ))}
            </ol>
          </div>
          {!sample && <ReportButton type="paper" id={p.id} signedIn={!!me} />}
        </div>

        <div className="min-w-0 space-y-8">
          <section id="read" className="scroll-mt-20">
            {older && <p className="mb-3 text-sm text-stone-700"><T v={{ n: older.no }}>{"You are reading version {n}."}</T> <Link href={`${path}#read`} className={LINK}><T>Open the latest</T></Link></p>}
            {sample ? (
              <div className={`${CARD} overflow-clip shadow-sm`}>
                <PaperHead title={p.title} />
                <div className="bg-stone-100 p-3 sm:p-8">
                  <div className="mx-auto min-h-[70vh] max-w-3xl space-y-6 bg-white p-6 shadow-sm sm:p-12">
                    {sampleText(slug).map(([title, body]) => (
                      <div key={title}>
                        <h2 className="font-playfair text-xl font-semibold text-stone-900">{title}</h2>
                        <p className="mt-2 leading-relaxed text-stone-800">{body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <Reader key={older?.no ?? "latest"} paper={p.id} pages={older?.pages ?? p.pages} title={p.title} path={path} start={pageOf(query.page)} resume={p.lastPage} no={older?.no} signedIn={!!me} />
            )}
          </section>

          {methods.length > 0 && (
            <Section title="Method">
              <dl className="grid gap-5 sm:grid-cols-2">
                {methods.map(([k, f]) => (
                  <div key={k}>
                    <dt className="text-sm font-semibold text-stone-900"><T>{f.label}</T></dt>
                    <dd className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-stone-700">{p.methodology[k as MethodField]}</dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}

          {!sample && <Section title="Statements">
            <dl className="space-y-4 text-sm leading-relaxed text-stone-800">
              <div><dt className="font-semibold"><T>Use of AI tools</T></dt><dd className="mt-1 whitespace-pre-line">{p.aiUsed ? p.aiStatement : <T>The authors state that no AI tools were used.</T>}</dd></div>
              {p.funding && <div><dt className="font-semibold"><T>Funding</T></dt><dd className="mt-1 whitespace-pre-line">{p.funding}</dd></div>}
              {p.competingInterests && <div><dt className="font-semibold"><T>Competing interests</T></dt><dd className="mt-1 whitespace-pre-line">{p.competingInterests}</dd></div>}
            </dl>
          </Section>}

          {p.references.length > 0 && (
            <Section title="References">
              <ol className="list-decimal space-y-3 pl-6 text-sm leading-relaxed text-stone-800">
                {p.references.map((r, i) => (
                  <li key={i} className="break-words pl-1">
                    {r.text} {r.doi ? <a href={`https://doi.org/${r.doi}`} rel="nofollow ugc noopener" className={LINK}>doi:{r.doi}</a> : r.url && <a href={r.url} rel="nofollow ugc noopener" className={LINK}>{new URL(r.url).hostname}</a>}
                  </li>
                ))}
              </ol>
            </Section>
          )}

          {p.supplements.length > 0 && (
            <Section title="Supplementary files">
              <ul className="divide-y divide-stone-200">
                {p.supplements.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-0"><p className="font-medium text-stone-900">{s.title}</p><p className="break-all text-sm text-stone-600">{s.filename}, {Math.max(1, Math.round(s.bytes / 1024))} KB</p></div>
                    <FileLink href={me ? `/api/research/papers/${p.id}/file?supplement=${s.id}` : null} path={path}><Download aria-hidden />{me ? <T>Download</T> : <T>Sign in to download</T>}</FileLink>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>

      {p.related.length > 0 && (
        <section>
          <h2 className="mb-4 font-playfair text-2xl font-semibold text-stone-900"><T>Related papers</T></h2>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{p.related.map((r) => <li key={r.id}><PaperCard paper={r} /></li>)}</ul>
        </section>
      )}
    </div>
  )
}
