/** Library entry (/education/library/…) that explains each yoga the engine reports, by yoga id. Client-safe. */
import type { Yoga } from "./types"

const NABHASA: Record<string, string> = {
  gada: "gada-yoga", sakata: "shakata-nabhasa-yoga", vihaga: "vihaga-yoga", sringhataka: "shringataka-yoga", hala: "hala-yoga", kamala: "kamala-yoga", vapee: "vapi-yoga",
  yupa: "yupa-yoga", ishu: "shara-yoga", sakti: "shakti-nabhasa-yoga", danda: "danda-yoga", nav: "nauka-yoga", kuta: "kuta-yoga", chhatra: "chhatra-yoga", "chapa-nabhasa": "chapa-yoga",
  "ardha-chandra": "ardha-chandra-yoga", chakra: "chakra-yoga", samudra: "samudra-yoga", rajju: "rajju-yoga", musala: "musala-yoga", nala: "nala-yoga", srik: "mala-yoga", sarpa: "bhujanga-yoga",
  gola: "gola-yoga", yuga: "yuga-yoga", sula: "shula-nabhasa-yoga", kedara: "kedara-yoga", pasa: "pasha-yoga", damini: "dama-yoga", vallaki: "vina-yoga",
}

export const YOGA_LIBRARY: Record<string, string> = {
  ...Object.fromEntries(Object.entries(NABHASA).map(([id, slug]) => [`nabhasa-${id}`, slug])),
  "gaja-kesari": "gajakesari-yoga", shakata: "shakata-yoga", "budha-aditya": "budhaditya-yoga", "chandra-mangala": "chandra-mangala-yoga",
  "mahapurusha-ruchaka": "ruchaka-yoga", "mahapurusha-bhadra": "bhadra-yoga", "mahapurusha-hamsa": "hamsa-yoga", "mahapurusha-malavya": "malavya-yoga", "mahapurusha-sasa": "shasha-yoga",
  sunapha: "sunapha-yoga", anapha: "anapha-yoga", durudhara: "durudhara-yoga", kemadruma: "kemadruma-yoga", vesi: "vesi-yoga", vasi: "voshi-yoga", ubhayachari: "ubhayachari-yoga",
  adhi: "adhi-yoga", amala: "amala-yoga", lakshmi: "lakshmi-yoga", saraswati: "saraswati-yoga", "shubha-kartari": "shubha-kartari-yoga", "papa-kartari": "papa-kartari-yoga",
  raja: "raja-yoga", "dharma-karmadhipati": "dharma-karmadhipati-yoga", "viparita-raja": "viparita-raja-yoga", "viparita-harsha": "harsha-yoga", "viparita-sarala": "sarala-yoga", "viparita-vimala": "vimala-yoga",
  parivartana: "parivartana-yoga", "neecha-bhanga-raja": "neecha-bhanga", "kaal-sarp": "kaal-sarp-dosha",
  chatussagara: "chatuh-sagara-yoga", vasumathi: "chandra-dhana-yoga", rajalakshana: "rajalakshana-yoga", parvata: "parvata-yoga", kahala: "kahala-yoga", mahabhagya: "mahabhagya-yoga",
  pushkala: "pushkala-yoga", gauri: "gauri-yoga", bharathi: "bharati-yoga", kusuma: "kusuma-yoga", chapa: "chapa-raja-yoga", malika: "malika-yoga", sankha: "shankha-yoga", bheri: "bheri-yoga",
  mridanga: "mridanga-yoga", brahma: "brahma-lords-yoga", indra: "indra-lords-yoga", ravi: "ravi-karma-yoga", go: "go-yoga", trilochana: "trilochana-yoga", jaya: "jaya-yoga",
  duryoga: "duryoga", daridra: "daridra-yoga", "sareera-soukhya": "sharira-yogas", dehapushti: "sharira-yogas",
  "dhana-fifth": "dhana-fifth-yoga", "dhana-lagna": "dhana-lagna-yoga", bahudravyarjana: "bahudravyarjana-yoga", swaveeryaddhana: "swavirya-dhana-yoga",
  "anthyavayasi-dhana": "vayas-dhana-yogas", "balya-dhana": "vayas-dhana-yogas", "bhratru-dhana": "mula-dhana-yogas", "matru-dhana": "mula-dhana-yogas", "kalatra-dhana": "mula-dhana-yogas",
  "amaranantha-dhana": "amaranantha-dhana-yoga", "ayatna-dhana": "ayatna-dhana-yoga", vagmi: "vagmi-yoga",
}

/** Found in about a quarter or more of all charts (measured on 1,500 births), so shown after the rest. */
const COMMON = new Set([
  "raja", "viparita-raja", "budha-aditya", "neecha-bhanga-raja", "parivartana", "matru-dhana", "vesi", "vasi", "ubhayachari",
  ...["gola", "yuga", "sula", "kedara", "pasa", "damini", "vallaki"].map((x) => `nabhasa-${x}`),
])
const ORDER: Yoga["category"][] = ["mahapurusha", "raja", "dhana", "lunar", "solar", "other"]

/** Nabhasa yogas read mostly for difficulty. They aren't doshas, but must not be shown as good ones. */
const DIFFICULT = new Set(["sakata", "sakti", "danda", "kuta", "nala", "sarpa", "gola", "yuga"].map((x) => `nabhasa-${x}`))
export const isDifficult = (y: Yoga) => DIFFICULT.has(y.id ?? "")

/** The yogas of a chart that aren't doshas, most telling first and difficult ones last. */
export function leadingYogas(yogas: readonly Yoga[]): Yoga[] {
  const rank = (y: Yoga) => ORDER.indexOf(y.category) + (COMMON.has(y.id ?? "") ? 10 : 0) + (isDifficult(y) ? 20 : 0)
  return yogas.filter((y) => y.present && y.category !== "dosha").sort((a, b) => rank(a) - rank(b))
}
