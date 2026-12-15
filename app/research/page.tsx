
import { T } from "@/lib/i18n"

export default function ResearchPage() {
	return (
		<main className="max-w-6xl mx-auto px-4 py-10">
			<h1 className="text-3xl font-bold text-gray-900 mb-4"><T>Research Papers</T></h1>
			<p className="text-gray-600 mb-8">
				<T>{"Curated academic papers and research materials in Vedic astrology. This is a placeholder page."}</T>
			</p>
			<div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
				<div className="rounded-xl border bg-white p-6 shadow-sm">
					<h3 className="font-semibold text-gray-900"><T>Coming soon</T></h3>
					<p className="text-sm text-gray-600"><T>We are compiling peer-reviewed resources.</T></p>
				</div>
			</div>
		</main>
	)
}
