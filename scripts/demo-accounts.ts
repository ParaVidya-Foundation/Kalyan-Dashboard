/**
 * Made-up people for `pnpm demo` (docs/demo.md). None of them exist, and neither do the places they
 * name. The passwords are public on purpose: they only open the demo's own database, which lives in
 * memory on the computer that runs it. Never use them, or these accounts, anywhere else.
 */
export const DEMO_PASSWORD = "Demo-only-2026"

export const PEOPLE = [
  {
    username: "asha", email: "asha@kalyan.test", name: "Asha Rao", kind: "researcher", colours: ["#7c3aed", "#f59e0b"], figure: "long",
    headline: "Researcher in dasha timing and birth-time records",
    biography: "Demo account: this person doesn't exist.\n\nAsha compares dated life events with Vimshottari periods and writes down the method before looking at any chart. Asha is interested in clean records, stated uncertainty and results that others can repeat.",
    systems: ["parashari", "jaimini"], expertise: ["Dasha timing", "Birth-time rectification", "Nakshatra"], interests: ["Statistics", "Sanskrit texts", "Event timing"], skills: ["Chart rectification", "Data analysis", "Sanskrit reading"],
    languages: ["en", "hi", "mr"], affiliation: "Example Institute of Jyotish Studies", affiliations: [{ name: "Sample Society for Dated Records", role: "Fellow" }],
    education: [{ title: "M.A. in Sanskrit", place: "Example University", from: "2008", to: "2010" }, { title: "Jyotish Acharya", place: "Sample School of Jyotish", from: "2010", to: "2012" }],
    experience: [{ title: "Senior researcher", place: "Example Institute of Jyotish Studies", from: "2016" }, { title: "Research assistant", place: "Sample Archive", from: "2012", to: "2016" }],
    city: "Pune", region: "Maharashtra", country: "India", website: "https://asha.example/",
    qualification: { title: "Jyotish Acharya", issuer: "Sample School of Jyotish", year: 2012 },
    birth: { gender: "female", date: "1984-03-14", time: "06:25", place: "Pune", latitude: 18.5204, longitude: 73.8567 },
    article: { title: "Write the method down before you open the chart", summary: "Why a rule fixed in advance makes a study of timing easier to trust.", points: ["Decide which events count, and how exact their dates must be.", "Fix the ayanamsha, the house system and the orb before looking.", "Publish the result either way, with the number of charts that were left out."] },
    paper: { title: "Vimshottari periods and dated career changes: a demo paper", type: "empirical", category: "dasha", keywords: ["dasha", "vimshottari", "career"] },
  },
  {
    username: "vikram", email: "vikram@kalyan.test", name: "Vikram Joshi", kind: "astrologer", colours: ["#0f766e", "#facc15"], figure: "short",
    headline: "Practising astrologer: muhurta and prashna",
    biography: "Demo account: this person doesn't exist.\n\nVikram reads charts for families and small businesses and keeps notes on every question asked. Vikram writes about choosing dates with the panchang and about saying clearly what a chart can't show.",
    systems: ["parashari", "prashna", "muhurta"], expertise: ["Muhurta", "Prashna", "Dasha timing"], interests: ["Panchang", "Event timing", "Teaching beginners"], skills: ["Electional astrology", "Consultation", "Chart rectification"],
    languages: ["en", "hi", "te"], affiliation: "Sample Jyotish Centre", affiliations: [{ name: "Example Circle of Astrologers", role: "Member" }],
    education: [{ title: "Jyotish Visharad", place: "Sample School of Jyotish", from: "2005", to: "2007" }, { title: "B.Sc. in Mathematics", place: "Example University", from: "2001", to: "2004" }],
    experience: [{ title: "Consulting astrologer", place: "Sample Jyotish Centre", from: "2009" }],
    city: "Hyderabad", region: "Telangana", country: "India", website: "https://vikram.example/",
    qualification: { title: "Jyotish Visharad", issuer: "Sample School of Jyotish", year: 2007 },
    birth: { gender: "male", date: "1979-11-02", time: "21:40", place: "Hyderabad", latitude: 17.385, longitude: 78.4867 },
    article: { title: "Five things to read in the panchang before choosing a date", summary: "Tithi, vara, nakshatra, yoga and karana, in the order they are usually checked.", points: ["Start with the tithi, and note when it ends.", "Check the weekday and the nakshatra together.", "Leave out the hours of Rahu Kalam where the family follows that custom."] },
    paper: { title: "How two readers judged the same prashna charts: a demo paper", type: "empirical", category: "comparative-research", keywords: ["prashna", "agreement", "method"] },
  },
  {
    username: "meera", email: "meera@kalyan.test", name: "Meera Iyer", kind: "teacher", colours: ["#be185d", "#38bdf8"], figure: "bun",
    headline: "Teaches nakshatras and chart reading to beginners",
    biography: "Demo account: this person doesn't exist.\n\nMeera has taught small evening classes for ten years and builds every lesson around one chart. Meera collects the questions students ask most and answers them in short articles.",
    systems: ["parashari", "kp"], expertise: ["Nakshatra", "Teaching", "Divisional charts"], interests: ["Panchang", "Sanskrit texts", "Teaching beginners"], skills: ["Teaching", "Course writing", "Sanskrit reading"],
    languages: ["en", "ta", "hi"], affiliation: "Example Evening School", affiliations: [],
    education: [{ title: "M.A. in Philosophy", place: "Example University", from: "2006", to: "2008" }],
    experience: [{ title: "Teacher of Jyotish", place: "Example Evening School", from: "2014" }, { title: "School teacher", place: "Sample Public School", from: "2008", to: "2014" }],
    city: "Chennai", region: "Tamil Nadu", country: "India", website: "https://meera.example/",
    qualification: { title: "M.A. in Philosophy", issuer: "Example University", year: 2008 },
    birth: { gender: "female", date: "1982-08-21", time: "11:05", place: "Chennai", latitude: 13.0827, longitude: 80.2707 },
    article: { title: "Learning the 27 nakshatras without memorising a table", summary: "A way to learn the nakshatras in groups of three, with one chart a week.", points: ["Learn the nine lords first: they repeat three times.", "Find the Moon's nakshatra in a chart you know.", "Read about one nakshatra a day, and say it back the next morning."] },
    paper: { title: "Which nakshatras beginners confuse: a demo paper", type: "textual", category: "nakshatra", keywords: ["nakshatra", "teaching", "beginners"] },
  },
] as const
