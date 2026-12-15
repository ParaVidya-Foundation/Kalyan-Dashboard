/**
 * Lets the rule-based chat read questions typed in an Indian language. The chat's rules look for English
 * words, so a question about a known subject (planet, house, dasha, career, …) is turned into the English
 * question those rules answer. Nothing is sent anywhere; English and transliterated text passes unchanged.
 */

/**
 * [question about the reader's own chart, question about the term itself, how the languages write it].
 * Stems only, because these languages add endings; "_" joins the words of a phrase. Longer stems win.
 */
const SUBJECTS: [string, string | null, string][] = [
  ["What is sade sati", "What is sade sati", "साढ़ेसाती साढ़े_साती साडेसाती সাড়েসাতি সাড়ে_সাতি ఏలినాటి_శని ఏలినాటిశని ఏల్నాటి_శని ஏழரைச்_சனி ஏழரை_சனி"],
  ["Am I manglik?", "What is manglik", "मांगलिक मंगल_दोष मंगलदोष मंगळ_दोष मंगळदोष মাঙ্গলিক মঙ্গল_দোষ మాంగలిక కుజ_దోష కుజదోష మంగళ_దోష செவ்வாய்_தோஷ மாங்கலிக்"],
  ["Which dasha am I running?", "What is an antardasha", "अंतर्दशा अन्तर्दशा অন্তর্দশা అంతర్దశ புக்தி அந்தர்தசை"],
  ["Which dasha am I running?", "What is a dasha", "महादशा दशा মহাদশা দশা మహాదశ దశ மகாதசை தசை திசை"],
  ["What is my moon sign?", null, "चंद्र_राशि चन्द्र_राशि मेरी_राशि चंद्र_राशी चंद्रराशी माझी_राशी माझी_रास চন্দ্র_রাশি চন্দ্ররাশি আমার_রাশি చంద్ర_రాశి చంద్రరాశి నా_రాశి சந்திர_ராசி சந்திரராசி என்_ராசி"],
  ["What is my sun sign?", null, "सूर्य_राशि सूर्यराशि सूर्य_राशी सूर्यराशी সূর্য_রাশি সূর্যরাশি సూర్య_రాశి సూర్యరాశి சூரிய_ராசி"],
  ["What is my nakshatra?", "What is a nakshatra", "नक्षत्र নক্ষত্র నక్షత్ర நட்சத்திர"],
  ["How does my marriage look?", null, "विवाह शादी लग्न_कधी लग्नाब वैवाहिक जीवनसाथी जोडीदार বিবাহ বিয়ে জীবনসঙ্গী వివాహ పెళ్లి పెళ్ళి జీవిత_భాగస్వామి திருமண கல்யாண"],
  ["What is my lagna?", "What is a lagna", "लग्न লগ্ন లగ్న லக்ன லக்கின"],
  ["What is navamsa", "What is navamsa", "नवांश नवमांश নবাংশ నవాంశ நவாம்ச"],
  ["What is ashtakavarga", "What is ashtakavarga", "अष्टकवर्ग অষ্টকবর্গ అష్టకవర్గ அஷ்டகவர்க்க அஷ்டவர்க்க"],
  ["What is my shadbala?", "What is shadbala", "षड्बल षडबल ষড়বল ষড়্বল షడ్బల ஷட்பல சட்பல"],
  ["What was my birth panchang?", "What is panchang", "पंचांग पञ्चाङ्ग পঞ্চাঙ্গ পঞ্জিকা పంచాంగ பஞ்சாங்க"],
  ["Which yogas are present?", "What is a yoga", "योग যোগ యోగ யோக"],
  ["What is retrograde", "What is retrograde", "वक्री বক্রী వక్ర வக்ர"],
  ["What is combust", "What is combust", "अस्त_ग्रह अस्तंगत অস্তগত অস্তমিত అస్తంగత அஸ்தங்க அஸ்தமன"],
  ["Explain this chart", null, "कुंडली_समझा चार्ट_समझा कुंडली_समजाव चार्ट_समजाव কুণ্ডলী_ব্যাখ্যা চার্ট_ব্যাখ্যা కుండలిని_వివరించ చార్ట్_వివరించ చార్ట్‌ను_వివరించ ஜாதகத்தை_விளக்க கட்டத்தை_விளக்க"],
  ["Will higher education benefit me?", null, "शिक्षा पढ़ाई शिक्षण শিক্ষা পড়াশোনা విద్య చదువు கல்வி படிப்பு"],
  ["Will I build wealth?", null, "धन पैसा पैसे संपन्न श्रीमंत ধন টাকা অর্থ సంపద ధన డబ్బు செல்வ பண தனம்"],
  ["How does my career look?", null, "करियर कैरियर करिअर नौकरी नोकरी व्यवसाय ক্যারিয়ার চাকরি পেশা కెరీర్ ఉద్యోగ వృత్తి வேலை தொழில் பணியி"],
  ["What about children?", null, "संतान बच्च मुले मुलां अपत्य সন্তান పిల్లల సంతాన குழந்தை பிள்ளை"],
  ["Will I own property?", null, "संपत्ति मकान जमीन ज़मीन मालमत्ता स्थावर সম্পত্তি বাড়ি জমি ఆస్తి ఇల్లు భూమి சொத்து சொந்த_வீடு நில"],
  ["What about my siblings?", null, "भाई बहन भावंड ভাইবোন ভাই সহোদর సోదర తోబుట్టు உடன்பிறப்பு உடன்பிறந்த சகோதர"],
  ["What about my parents?", null, "माता-पिता माता_पिता आई-वडील आई_वडील আমার_বাবা বাবা-মা পিতামাতা মা-বাবা తల్లిదండ్రు பெற்றோர்"],
  ["Will I own a vehicle?", null, "वाहन गाड़ी गाडी গাড়ি যানবাহন వాహన కారు வாகன"],
  ["What about my spiritual path?", null, "आध्यात्मिक अध्यात्म আধ্যাত্মিক ఆధ్యాత్మిక ஆன்மீக ஆன்மிக"],
  ["How is my health?", null, "स्वास्थ्य सेहत आरोग्य স্বাস্থ্য ఆరోగ్య உடல்நல உடல்_நல ஆரோக்கிய"],
  ["Where is the Sun?", null, "सूर्य रवि সূর্য রবি సూర్య రవి சூரிய ஞாயிறு"],
  ["Where is the Moon?", null, "चंद्र चन्द्र চন্দ্র చంద్ర சந்திர"],
  ["Where is Mars?", null, "मंगल मंगळ মঙ্গল కుజ అంగారక మంగళ செவ்வாய்"],
  ["Where is Mercury?", null, "बुध বুধ బుధ புதன்"],
  ["Where is Jupiter?", null, "गुरु गुरू बृहस्पति বৃহস্পতি গুরু గురు బృహస్పతి குரு வியாழ"],
  ["Where is Venus?", null, "शुक्र শুক্র శుక్ర சுக்கிர சுக்ர"],
  ["Where is Saturn?", null, "शनि शनी শনি శని சனி"],
  ["Where is Rahu?", null, "राहु राहू রাহু రాహు ராகு"],
  ["Where is Ketu?", null, "केतु केतू কেতু కేతు கேது"],
]

/** "What is …" without "my": the reader asks about the term, not about their chart. */
const DEFINES = /क्या (होता|होती|होते)|का अर्थ|का मतलब|म्हणजे|मतलब|মানে|অর্থ কী|কাকে বলে|అంటే|என்றால்/
const HOUSE = /भाव|घर में|घरात|स्थान|ভাব|ভাবে|ঘরে|భావ|స్థాన|பாவ|வீடு|வீட்/
/** House numbers as words, 1 to 12 (stems). */
const NUMBERS = [
  "पहल प्रथम पहिल প্রথম మొదటి ప్రథమ முதல் முதலாம்",
  "दूसर द्वितीय दुसर দ্বিতীয় రెండవ రెండో ద్వితీయ இரண்டாம்",
  "तीसर तृतीय तिसर তৃতীয় మూడవ మూడో తృతీయ மூன்றாம்",
  "चौथ चतुर्थ চতুর্থ నాల్గవ నాలుగవ నాలుగో చతుర్థ நான்காம்",
  "पांचव पाँचव पाचव पंचम পঞ্চম ఐదవ ఐదో పంచమ ஐந்தாம்",
  "छठ षष्ठ सहाव ষষ্ঠ ఆరవ ఆరో షష్ఠ ஆறாம்",
  "सातव सप्तम সপ্তম ఏడవ ఏడో సప్తమ ஏழாம்",
  "आठव अष्टम অষ্টম ఎనిమిదవ ఎనిమిదో అష్టమ எட்டாம்",
  "नौव नवम नवव নবম తొమ్మిదవ తొమ్మిదో నవమ ஒன்பதாம்",
  "दसव दशम दहाव দশম పదవ పదో దశమ பத்தாம்",
  "ग्यारहव एकादश अकराव একাদশ పదకొండవ పదకొండో ఏకాదశ பதினொன்றாம்",
  "बारहव द्वादश बाराव দ্বাদশ పన్నెండవ పన్నెండో ద్వాదశ பன்னிரண்டாம்",
]

const INDIC = /[\u0900-\u0DFF]/
/** One spelling for letters that Unicode allows to be written in two ways, and no invisible joiners. */
const clean = (s: string) => s.normalize("NFC").replace(/[\u200B-\u200D]/g, "").replace(/[०-९০-৯౦-౯௦-௯]/g, (d) => String((d.charCodeAt(0) - 0x0966) % 0x80))
const stems = (list: string) => clean(list).split(" ").map((s) => s.replace(/_/g, " "))

const TABLE = SUBJECTS.flatMap(([mine, term, list]) => stems(list).map((stem) => ({ stem, mine, term }))).sort((a, b) => b.stem.length - a.stem.length)
const HOUSE_NUMBERS = NUMBERS.flatMap((list, i) => stems(list).map((stem) => ({ stem, n: i + 1 }))).sort((a, b) => b.stem.length - a.stem.length)

export function questionToEnglish(question: string): string {
  if (!INDIC.test(question)) return question
  const text = clean(question)
  if (HOUSE.test(text)) {
    const digits = /\d{1,2}/.exec(text)
    const n = digits ? Number(digits[0]) : HOUSE_NUMBERS.find((h) => text.includes(h.stem))?.n
    if (n !== undefined) return `Tell me about my ${n}th house`
  }
  const hit = TABLE.find((s) => text.includes(s.stem))
  if (!hit) return question
  return hit.term && DEFINES.test(text) ? hit.term : hit.mine
}
