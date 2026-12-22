import "server-only"

/**
 * The stage tests. This file stays on the server: a browser gets the questions without the answers.
 * The first option written here is the right one; the order people see is fixed by `optionsOf`.
 * Written from the standard textbook teaching; still to be reviewed by an astrologer.
 */
type Q = [question: string, right: string, ...wrong: [string, string, string]]
export const TESTS: Record<string, Q[]> = {
  "vedic-astrology": [
    ["What does the word Jyotisha refer to?", "The science of light, of the heavenly bodies", "The science of herbs", "The science of sound", "The science of building"],
    ["Jyotisha is counted among which group of texts?", "The six Vedangas", "The eighteen Puranas", "The four Vedas themselves", "The Upanishads"],
    ["How many Vedangas are there?", "Six", "Four", "Nine", "Twelve"],
    ["Into which three branches (skandhas) is Jyotisha traditionally divided?", "Siddhanta, Samhita and Hora", "Dharma, Artha and Kama", "Vata, Pitta and Kapha", "Rig, Yajur and Sama"],
    ["Which branch deals with the birth charts of people?", "Hora", "Siddhanta", "Samhita", "Shiksha"],
    ["Which branch deals with astronomical calculation?", "Siddhanta (Ganita)", "Hora", "Samhita", "Muhurta"],
  ],
  signs: [
    ["How many degrees does one sign cover?", "30", "12", "27", "45"],
    ["Which zodiac does Vedic astrology normally use?", "Sidereal", "Tropical", "Draconic", "Heliocentric"],
    ["Which of these are the movable (chara) signs?", "Mesha, Karka, Tula, Makara", "Vrishabha, Simha, Vrishchika, Kumbha", "Mithuna, Kanya, Dhanu, Meena", "Mesha, Simha, Dhanu, Meena"],
    ["Which element is linked with Mesha, Simha and Dhanu?", "Fire", "Earth", "Air", "Water"],
    ["Who rules Karka (Cancer)?", "The Moon", "The Sun", "Mercury", "Jupiter"],
    ["Which two signs are ruled by Saturn?", "Makara and Kumbha", "Dhanu and Meena", "Mesha and Vrishchika", "Mithuna and Kanya"],
  ],
  planets: [
    ["How many grahas does Vedic astrology traditionally use?", "Nine", "Seven", "Ten", "Twelve"],
    ["Rahu and Ketu are", "the two lunar nodes", "two moons of Jupiter", "fixed stars", "the outermost planets"],
    ["Which graha is the natural significator (karaka) of the mother?", "The Moon", "The Sun", "Mars", "Saturn"],
    ["Which graha is the natural significator of the father?", "The Sun", "The Moon", "Mercury", "Venus"],
    ["Which graha is counted as a strong natural benefic?", "Jupiter", "Saturn", "Mars", "Rahu"],
    ["How far apart are Rahu and Ketu always?", "180 degrees", "90 degrees", "120 degrees", "60 degrees"],
  ],
  houses: [
    ["Which houses are the kendras?", "1, 4, 7 and 10", "1, 5 and 9", "3, 6, 10 and 11", "6, 8 and 12"],
    ["Which houses are the trikonas?", "1, 5 and 9", "1, 4 and 7", "2, 6 and 10", "3, 7 and 11"],
    ["Which houses are the dusthanas?", "6, 8 and 12", "1, 5 and 9", "2, 7 and 10", "4, 7 and 10"],
    ["Which house is mainly read for marriage and partnership?", "The 7th", "The 3rd", "The 9th", "The 12th"],
    ["Which houses are the marakas?", "2 and 7", "1 and 9", "4 and 10", "5 and 11"],
    ["Which group of houses is linked with dharma?", "1, 5 and 9", "2, 6 and 10", "3, 7 and 11", "4, 8 and 12"],
  ],
  "birth-chart": [
    ["What is the lagna?", "The sign rising on the eastern horizon at birth", "The sign of the Sun at birth", "The sign overhead at noon", "The sign of the full Moon"],
    ["Which three details are needed to work out a birth chart?", "Date, time and place of birth", "Name, date and place", "Date, blood group and time", "Name, father's name and time"],
    ["About how long does one sign take to rise, on average?", "Two hours", "Thirty minutes", "Six hours", "One day"],
    ["What is the ayanamsa?", "The difference between the tropical and sidereal zodiacs", "The length of a lunar month", "The speed of the lagna", "The distance to the Moon"],
    ["In a Moon chart (Chandra kundali), what is taken as the first house?", "The sign of the Moon", "The sign of the Sun", "The rising sign", "Mesha"],
    ["In the North Indian chart style, what stays in a fixed position?", "The houses", "The signs", "The planets", "The nakshatras"],
  ],
  strengths: [
    ["How many sources of strength make up Shadbala?", "Six", "Four", "Eight", "Ten"],
    ["In which sign is the Sun exalted?", "Mesha", "Tula", "Karka", "Makara"],
    ["In which sign is Saturn debilitated?", "Mesha", "Tula", "Kumbha", "Kanya"],
    ["In which sign is Jupiter exalted?", "Karka", "Makara", "Dhanu", "Simha"],
    ["Dig bala is strength from", "direction", "speed", "daylight", "aspects"],
    ["Where do Jupiter and Mercury have full directional strength?", "In the 1st house", "In the 4th house", "In the 7th house", "In the 10th house"],
  ],
  aspects: [
    ["Which house from itself does every graha fully aspect?", "The 7th", "The 2nd", "The 6th", "The 12th"],
    ["Which special aspects does Mars have?", "4th and 8th", "3rd and 10th", "5th and 9th", "2nd and 12th"],
    ["Which special aspects does Jupiter have?", "5th and 9th", "4th and 8th", "3rd and 10th", "6th and 11th"],
    ["Which special aspects does Saturn have?", "3rd and 10th", "5th and 9th", "4th and 8th", "2nd and 11th"],
    ["What is yuti?", "Grahas together in one sign", "Grahas in opposite signs", "A graha moving backwards", "A graha in its own sign"],
    ["What makes a graha combust (asta)?", "Being too close to the Sun", "Being opposite the Moon", "Being in an enemy's sign", "Being with Rahu"],
  ],
  yogas: [
    ["A raja yoga is classically formed by a link between the lords of", "kendras and trikonas", "the 6th and 8th houses", "the 2nd and 12th houses", "the 3rd and 6th houses"],
    ["How many Pancha Mahapurusha yogas are there?", "Five", "Three", "Seven", "Nine"],
    ["Which graha forms Hamsa yoga?", "Jupiter", "Venus", "Saturn", "Mars"],
    ["Which graha forms Ruchaka yoga?", "Mars", "Mercury", "Jupiter", "Saturn"],
    ["Mangal dosha is judged from the position of", "Mars", "Saturn", "Rahu", "the Sun"],
    ["Kaal Sarp is said to form when all seven grahas are", "on one side of the Rahu–Ketu axis", "in kendras", "in one sign", "retrograde"],
  ],
  vargas: [
    ["What is another name for the D9 chart?", "Navamsa", "Dashamsha", "Hora", "Drekkana"],
    ["Into how many parts does the Navamsa divide a sign?", "Nine", "Seven", "Ten", "Twelve"],
    ["Which divisional chart is mainly read for profession?", "D10 (Dashamsha)", "D7 (Saptamsha)", "D4 (Chaturthamsha)", "D12 (Dvadashamsha)"],
    ["Which divisional chart is mainly read for children?", "D7 (Saptamsha)", "D10 (Dashamsha)", "D16 (Shodashamsha)", "D2 (Hora)"],
    ["When is a graha vargottama?", "When it is in the same sign in D1 and D9", "When it is exalted in D1", "When it is with the Moon", "When it is in the 9th house"],
    ["How many charts does the shodashavarga scheme have?", "Sixteen", "Six", "Seven", "Ten"],
  ],
  nakshatras: [
    ["How many nakshatras are used in the usual scheme?", "27", "12", "24", "36"],
    ["How long is one nakshatra?", "13°20′", "30°", "12°", "10°"],
    ["How many padas does each nakshatra have?", "Four", "Two", "Three", "Nine"],
    ["Which nakshatra comes first?", "Ashwini", "Rohini", "Krittika", "Revati"],
    ["Which is sometimes counted as the 28th nakshatra?", "Abhijit", "Pushya", "Magha", "Swati"],
    ["The birth star (janma nakshatra) is the nakshatra of the", "Moon", "Sun", "lagna lord", "Jupiter"],
  ],
  dashas: [
    ["How long is the full Vimshottari cycle?", "120 years", "100 years", "108 years", "36 years"],
    ["From what is the first Vimshottari dasha worked out?", "The Moon's nakshatra at birth", "The Sun's sign at birth", "The weekday of birth", "The lagna's degree"],
    ["Which graha has the longest Vimshottari mahadasha, 20 years?", "Venus", "Saturn", "Jupiter", "Rahu"],
    ["How long is Saturn's Vimshottari mahadasha?", "19 years", "16 years", "7 years", "10 years"],
    ["What is an antardasha?", "A sub-period within a mahadasha", "The last year of life", "A transit of the Moon", "A divisional chart"],
    ["How long is the full Yogini dasha cycle?", "36 years", "120 years", "60 years", "27 years"],
  ],
  transits: [
    ["What does gochara mean?", "The movement of grahas through the signs now", "The position of grahas at birth", "The rising sign", "The dasha order"],
    ["About how long does Saturn stay in one sign?", "Two and a half years", "One month", "One year", "Seven years"],
    ["About how long does Jupiter stay in one sign?", "One year", "One month", "Two and a half years", "Eighteen months"],
    ["Sade Sati is Saturn's transit through which signs?", "The 12th, 1st and 2nd from the Moon", "The 1st, 5th and 9th from the lagna", "The 6th, 8th and 12th from the Sun", "The 4th, 7th and 10th from the Moon"],
    ["In which direction do Rahu and Ketu move, on average?", "Backwards through the zodiac", "Forwards through the zodiac", "They don't move", "Forwards, twice as fast as Saturn"],
    ["What does ashtakavarga use to judge transits?", "Points (bindus) in each sign", "The colour of the graha", "The weekday", "The length of the day"],
  ],
  timing: [
    ["What is muhurta?", "Choosing a suitable time to begin something", "Reading the palm", "Matching two charts", "Naming a child"],
    ["Which are the five limbs of the panchang?", "Tithi, vara, nakshatra, yoga and karana", "Lagna, rashi, varga, dasha and yoga", "Sun, Moon, Mars, Rahu and Ketu", "Earth, water, fire, air and space"],
    ["How many tithis are there in a lunar month?", "30", "27", "28", "15"],
    ["What does prashna read?", "The chart of the moment a question is asked", "The chart of the parents", "The chart of the last eclipse", "The chart of the new year only"],
    ["Varshaphala is the chart for", "one year of life, from the solar return", "the whole life", "one day", "the country"],
    ["Event timing usually combines the birth chart with", "dashas and transits", "gemstones and mantras", "the name and address", "the weekday alone"],
  ],
  remedies: [
    ["What does upaya mean?", "A remedial measure", "A house of loss", "A type of dasha", "A fixed star"],
    ["Which gemstone is traditionally linked with the Sun?", "Ruby", "Pearl", "Emerald", "Blue sapphire"],
    ["Which gemstone is traditionally linked with the Moon?", "Pearl", "Ruby", "Yellow sapphire", "Diamond"],
    ["Which gemstone is traditionally linked with Mercury?", "Emerald", "Red coral", "Hessonite", "Pearl"],
    ["What is dana?", "Giving, as a remedy", "Fasting on a new Moon", "Reading a chart", "Lighting a lamp"],
    ["How should a health problem be treated?", "By a doctor; remedies never replace medical care", "With a gemstone only", "With a mantra only", "By waiting for a better dasha"],
  ],
  ethics: [
    ["What should a client's birth details be treated as?", "Confidential", "Public", "The astrologer's property", "Material for social media"],
    ["How is a difficult period best explained?", "As a tendency, with care and without causing fear", "As a certain disaster", "By saying nothing at all", "By selling a costly remedy"],
    ["What should an astrologer do when asked for the date of someone's death?", "Decline to predict it", "Give the exact day", "Ask for a higher fee", "Tell the relatives only"],
    ["What helps a client most when they speak of harming themselves?", "Guiding them to professional help at once", "A new gemstone", "Waiting for the next transit", "Changing their name"],
    ["What should happen when the birth time is uncertain?", "Say so, and explain what can't be judged", "Ignore it", "Make up a time", "Read the chart as if it were exact"],
    ["Which of these is honest practice?", "Explaining the limits of a prediction", "Promising a certain result", "Claiming to remove all karma", "Hiding the fee until the end"],
  ],
  "becoming-a-jyotishi": [
    ["Who is the sage of Brihat Parashara Hora Shastra?", "Parashara", "Jaimini", "Varahamihira", "Aryabhata"],
    ["Who wrote Brihat Jataka?", "Varahamihira", "Kalyana Varma", "Mantreswara", "Parashara"],
    ["Who wrote Saravali?", "Kalyana Varma", "Varahamihira", "Jaimini", "Mantreswara"],
    ["Who wrote Phaladeepika?", "Mantreswara", "Kalyana Varma", "Parashara", "Bhaskara"],
    ["Which system is known for chara karakas and rashi drishti?", "Jaimini", "Tajika", "KP", "Lal Kitab"],
    ["What makes a reading stronger?", "Several independent factors pointing the same way", "One yoga taken alone", "The longest report", "The most remedies"],
  ],
}

/** Where the right answer stands, the same every time: from the question's own text. */
const placeOf = (q: string) => [...q].reduce((n, c) => (n * 31 + c.codePointAt(0)!) % 9973, 7) % 4
const optionsOf = ([q, right, ...wrong]: Q) => {
  const options = [...wrong]
  options.splice(placeOf(q), 0, right)
  return options
}
/** What the browser gets. */
export const questionsOf = (stage: string) => TESTS[stage].map((q) => ({ question: q[0], options: optionsOf(q) }))
/** `answers` are the numbers of the chosen options. */
export function grade(stage: string, answers: number[]) {
  const right = TESTS[stage].map((q) => placeOf(q[0]))
  return { score: right.filter((r, i) => answers[i] === r).length, max: right.length, right }
}
