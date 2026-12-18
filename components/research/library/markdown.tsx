import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { PROSE } from "./styles"

/** Text written by people. react-markdown drops raw HTML and unsafe addresses; pictures from other sites are left out, so they can't track readers. */
export function Markdown({ children, trusted = false }: { children: string; trusted?: boolean }) {
  return (
    <div className={PROSE}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]} components={trusted ? undefined : { a: ({ href, children }) => <a href={href} rel="nofollow ugc noopener">{children}</a>, h1: ({ children }) => <h2>{children}</h2> }}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
