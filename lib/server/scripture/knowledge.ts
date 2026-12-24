import "server-only"
import { KEYWORD_LEVELS } from "../books/chat"
import { questionEmbedder } from "../books/embed"
import { createReranker } from "../books/knowledge"
import { embedderId, selectEmbedder } from "../books/providers"
import type { ScriptureDeps } from "./chat"
import { createScriptureModel, type ScriptureModel } from "./llm"
import { createScriptureStore, type Hit } from "./store"

/** Everything one question needs. `staff: true` only after `getBookManager()`: it includes texts that wait for a decision. */
export function scriptureDeps(staff = false): Omit<ScriptureDeps, "model"> & { model: ScriptureModel | null } {
  const embedder = selectEmbedder()
  return {
    store: createScriptureStore(embedder && embedderId(embedder), staff),
    model: createScriptureModel(),
    embed: questionEmbedder(embedder),
    rerank: createReranker<Hit>((h) => h.content),
    levels: embedder?.levels ?? KEYWORD_LEVELS,
  }
}
