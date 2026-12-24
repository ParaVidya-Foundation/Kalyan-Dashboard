/**
 * Finds every English text the interface can show, by reading the source:
 *  - text handed to `tr`, `t`, `<T>` and `<Tx>`;
 *  - plain text held in props and data of localized files (labels, messages, options), which is translated
 *    where it is drawn.
 */
import { execSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import ts from "typescript"

/** Outside the translated interface: see docs/i18n.md for why each is in English. */
const ENGLISH_ONLY = /^(app\/admin\/(blogs|aiblogs|books|scripture|numerology)|components\/education\/library\/desk|components\/scripture\/desk|components\/numerology\/admin|app\/blogs\/(write|new|edit)|components\/blogs\/(studio|desk)|app\/(api|auth|store|Cart|privacy|terms|layout)|components\/(store|seo|ui|common|education\/Book|cards\/cart)|app\/education\/(Books|chat)|components\/(theme-provider|providers)|components\/i18n\/i18n-sync)/
/** Articles, papers, quizzes and other sample content: only their buttons and labels are translated. */
const CONTENT = /research|education|SavedPaper|document-card/
/** Shared data whose text reaches the screen. */
const DATA = [
  "lib/nav/modules.ts", "lib/viz/planets.ts", "lib/account/actions.ts", "lib/account/details.ts", "lib/account/choices.ts", "lib/account/preferences.ts", "lib/account/profile-actions.ts", "lib/account-charts.ts", "lib/astro/rectification/rules.ts", "lib/astro/rectification/schema.ts", "lib/rectification/client.ts", "lib/reports/catalog.ts", "lib/scripture/catalog.ts",
  "lib/connect/types.ts", "lib/connect/messages.ts", "lib/education/actions.ts", "lib/auth/actions.ts", "lib/auth/messages.ts", "lib/auth/schemas.ts", "lib/birth-form.ts", "lib/api-helpers.ts", "lib/services/http.ts", "lib/server/profile-data.ts", "lib/astro/schema.ts", "lib/astro/options.ts",
  "lib/notices/types.ts", "lib/notices/plan.ts", "lib/notices/actions.ts", "lib/notices/messages.ts", "lib/astro/festivals.ts", "lib/astro/holidays.ts",
]

const PROSE = /[A-Za-z]{2}/
const CODE = /^(?:[a-z0-9]+(?:[-_:./[\]][^\s]*)+|[a-z][a-zA-Z]*|[A-Z][A-Za-z]*\/[A-Za-z_]+|#.*|\/.*|https?:.*|[A-Z_0-9]+|[A-Z]{2,})$/
const CLASSES = /(^|\s)(flex|grid|block|inline|absolute|relative|sticky|fixed|text-|bg-|px-|py-|p-\d|m[tblrxy]?-|w-|h-|rounded|border|font-|gap-|space-|items-|from-|to-|hover:|shadow|overflow|transition|@|sr-only|max-|min-|inset|size-|opacity|accent-|translate|animate)/
const ATTR_SKIP = /class|style|href|src|key|^id$|^d$|points|transform|viewBox|path|type|name$|role|autoComplete|sizes|fill|stroke|anchor|initial|target|rel|variant|size|tone|value|mode|method|lang|xmlns|accept|inputMode|preserveAspect|content|family|layout|side|align|offset/i

/** Selectors, lengths and id suffixes that look like words. */
const NOT_TEXT = /^(\.\/\S+|-?\d+px|\(min-width.*|\[[\w-]+\]|input, textarea.*|\{\w+\}-\w+|outline-none .*|persona, profession.*)$/
/** Names, addresses and text that only developers see. */
const NAMES = new Set(["Kalyan", "en-IN", "AmK", "support@kalyan.com", "ApiError", "Request body too large", "Request body must be valid JSON", "Invalid request", "© {value} PARAVIDYA FOUNDATION"])

export type Found = { text: string; file: string }

export function extractTexts(): { calls: Found[]; loose: Found[] } {
  const files = execSync("git ls-files -co --exclude-standard app components hooks", { encoding: "utf8" })
    .split("\n")
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f) && existsSync(f))
  const calls: Found[] = []
  const loose: Found[] = []
  for (const file of [...files, ...DATA]) {
    if (ENGLISH_ONLY.test(file)) continue
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const inCall = (node: ts.Node) => {
      const visit = (n: ts.Node) => {
        if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
          const compared = ts.isBinaryExpression(n.parent) && /[=<>]=/.test(n.parent.operatorToken.getText())
          if (PROSE.test(n.text) && !compared && !ts.isElementAccessExpression(n.parent)) calls.push({ text: n.text, file })
        } else ts.forEachChild(n, visit)
      }
      visit(node)
    }
    const visit = (n: ts.Node) => {
      if (ts.isImportDeclaration(n) || ts.isTypeNode(n) || ts.isExportDeclaration(n)) return
      // Page titles and descriptions for search engines and browser tabs.
      if (ts.isVariableDeclaration(n) && n.name.getText() === "metadata") return
      if (ts.isThrowStatement(n) && /useAuth/.test(n.getText())) return
      if (ts.isCallExpression(n) && /^(tr|t)$/.test(n.expression.getText())) {
        const [key, params] = n.arguments
        if (key) inCall(key)
        if (params && ts.isObjectLiteralExpression(params)) for (const p of params.properties) if (ts.isPropertyAssignment(p)) inCall(p.initializer)
        return
      }
      if (ts.isJsxElement(n) && n.openingElement.tagName.getText() === "T") {
        for (const c of n.children) {
          if (ts.isJsxText(c)) calls.push({ text: c.text.trim(), file })
          else if (ts.isJsxExpression(c) && c.expression) inCall(c.expression)
        }
        return
      }
      if (ts.isJsxAttribute(n)) {
        const name = n.name.getText()
        if (name === "k" && n.initializer && ts.isStringLiteral(n.initializer)) calls.push({ text: n.initializer.text, file })
        if (ATTR_SKIP.test(name) && !/^(aria-|title|subtitle|value)/.test(name)) return
      }
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !CONTENT.test(file)) {
        const text = n.text
        const parent = n.parent
        const isKey = (ts.isPropertyAssignment(parent) && parent.name === n) || ts.isElementAccessExpression(parent) || ts.isLiteralTypeNode(parent)
        const compared = ts.isBinaryExpression(parent) && /[=<>]=/.test(parent.operatorToken.getText())
        const inCode = ts.isPropertyAssignment(parent) && /^(href|id|key|icon|src|image|className|aliases|value|type|rel|url|timeZone|hour|minute)$/.test(parent.name.getText())
        const called = ts.isCallExpression(parent) ? parent.expression.getText() : ""
        if (PROSE.test(text) && !isKey && !compared && !inCode && !CODE.test(text) && (/^[A-Z]/.test(text) || !CLASSES.test(text)) && !/^(cn|clsx|fetch|require|dateTime|console\.|document\.|window\.|localStorage\.|new|.*\.(includes|startsWith|get|set|has|getItem|split|join|append|querySelector\w*|addEventListener|removeEventListener))/.test(called)) loose.push({ text, file })
      }
      ts.forEachChild(n, visit)
    }
    visit(source)
  }
  // Messages the server sends for the interface to show.
  for (const file of ["lib/server/rate-limit.ts", ...execSync("git ls-files -co --exclude-standard app/api", { encoding: "utf8" }).split("\n").filter((f) => f.endsWith("route.ts") && !/api\/(books|admin)\//.test(f) && existsSync(f))])
    for (const m of readFileSync(file, "utf8").matchAll(/(?:jsonError\(|error: |return )"([A-Z][^"]+)"/g)) calls.push({ text: m[1], file })
  const shown = ({ text }: Found) => !NOT_TEXT.test(text) && !NAMES.has(text)
  return { calls: calls.filter(shown), loose: loose.filter(shown) }
}
