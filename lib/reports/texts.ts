import type { PlanetId } from "@/lib/astro/constants"

/**
 * Traditional readings in our own words, each checked against Mantreswara's Phaladeepika (tr. V. Subrahmanya Sastri:
 * 2nd ed. 1950; 8.1-3 in the 1st ed., because those pages are missing from the scan of the 2nd). `good` is what the verse
 * promises, `care` what it warns of. Its statements about death, disfigurement, childlessness and the loss of relatives
 * are left out on purpose, and every report says so.
 */
export type Saying = { good?: string; care?: string; verse: string }
const s = (verse: string, good?: string, care?: string): Saying => ({ verse, ...(good && { good }), ...(care && { care }) })

/** Phaladeepika 8: each planet in houses 1 to 12 from the Lagna. */
export const IN_HOUSE: Record<PlanetId, Saying[]> = {
  Sun: [
    s("8.1", "courage, pride and a strong presence", "impatience, a quick temper and slowness in starting work"),
    s("8.2", undefined, "strain over money and learning, and hesitant speech"),
    s("8.2", "strength, bravery, wealth and generosity", "friction with relatives"),
    s("8.2", "service to the state", "unrest about home, land and friends, and the spending of family property"),
    s("8.3", "intelligence and a taste for wild, open country", "worry about happiness and money"),
    s("8.3", "fame, good qualities, wealth and victory over opponents"),
    s("8.3", undefined, "wandering, wounded pride and the displeasure of people in authority"),
    s("8.3", undefined, "loss of money and of friends, and weak eyesight"),
    s("8.4", "respect for the divine and for teachers, and good family ties", "differences with the father"),
    s("8.4", "praise, intelligence, vehicles, strength, wealth and fame"),
    s("8.4", "great wealth, authority and freedom from sorrow"),
    s("8.4", undefined, "differences with the father, weak eyesight and strain on money"),
  ],
  Moon: [
    s("8.5", "for a waxing Moon a strong constitution, fearlessness, influence and wealth", "for a waning Moon the verse says the reverse"),
    s("8.5", "riches, learning, soft speech and enjoyment of life"),
    s("8.5", "support from brothers and sisters, strength and power", "holding on to money too tightly"),
    s("8.6", "happiness, comforts, friends, vehicles, generosity and a good name"),
    s("8.6", "a fine intelligence, a gentle manner, good children and the role of an adviser"),
    s("8.6", undefined, "stomach trouble and moments of humiliation"),
    s("8.6", "an agreeable appearance and a loving partner"),
    s("8.7", undefined, "attention to health"),
    s("8.7", "prosperity, virtue and happiness through children"),
    s("8.7", "success from the very start of an undertaking, good deeds and help to good people"),
    s("8.7", "high-mindedness, riches, children and people who help"),
    s("8.7", undefined, "being misunderstood by others, low spirits and idleness"),
  ],
  Mars: [
    s("8.8", "an adventurous spirit", "injuries and harshness"),
    s("8.8", undefined, "strain over learning and money, and dependence on poor company"),
    s("8.8", "good qualities, wealth, bravery and happiness", "little support from brothers and sisters"),
    s("8.8", undefined, "strain over home, land, vehicles, friends and the mother's comfort"),
    s("8.9", undefined, "reverses, restlessness and gossip"),
    s("8.9", "wealth, fame and victory over opponents", "very strong passions"),
    s("8.9", undefined, "rash acts, wandering, and strain in marriage and health"),
    s("8.9", undefined, "shortage of money and criticism from others"),
    s("8.10", "the friendship of people in power", "being disliked by others"),
    s("8.10", "leadership, generosity and the praise of important people", "hardness towards others"),
    s("8.10", "riches, happiness, bravery and good character"),
    s("8.10", undefined, "eye trouble, harshness and careless talk about others"),
  ],
  Mercury: [
    s("8.11", "sweet and clever speech, a sharp mind and wide learning"),
    s("8.11", "wealth earned by one's own talent, poetry, and sincere, attractive speech"),
    s("8.11", "bravery and good brothers and sisters", "tiredness and low spirits"),
    s("8.11", "learning, wit, friends, land, wealth and enjoyment"),
    s("8.12", "learning, happiness, courage, children and skill with mantras"),
    s("8.12", "power over opponents", "anger in disputes, sharp speech and idleness"),
    s("8.12", "learning, elegance, greatness and a well-off partner"),
    s("8.12", "wide renown, authority and support for the family"),
    s("8.13", "learning, wealth, good conduct, a religious mind and eloquence"),
    s("8.13", "success in whatever is undertaken, learning, strength, happiness and truthfulness"),
    s("8.13", "truthfulness, great riches, happiness and people who help"),
    s("8.13", undefined, "low spirits, neglected studies, humiliation and inactivity"),
  ],
  Jupiter: [
    s("8.14", "good looks, good fortune, fearlessness and happiness through children"),
    s("8.14", "eloquence, wealth, learning and enjoyment of good food"),
    s("8.14", "a well-known brother or sister", "being slighted, and holding on to money too tightly"),
    s("8.14", "life with mother, friends, family and helpers, in happiness"),
    s("8.15", "intelligence and the role of adviser to people in power", "worry through children"),
    s("8.15", "victory over opponents and skill with mantras", "inactivity and being slighted"),
    s("8.15", "a good partner and children, an amiable nature and generosity"),
    s("8.15", undefined, "small means and a living earned in the service of others"),
    s("8.16", "fame in a high post, wealth, children and the wish to do good"),
    s("8.16", "right conduct, renown for virtue, riches and the friendship of rulers"),
    s("8.16", "wealth, fearlessness and vehicles"),
    s("8.16", undefined, "sharp words, idleness, and being disliked by others"),
  ],
  Venus: [
    s("8.17", "a healthy and beautiful body, and happiness"),
    s("8.17", "poetry and riches of many kinds"),
    s("8.17", undefined, "discontent, tight money and a lack of popularity"),
    s("8.17", "a good house, good vehicles, jewels, clothes and perfumes"),
    s("8.18", "great wealth, wisdom, children and the power to protect others"),
    s("8.18", "freedom from enemies", "little money, and grief through relationships"),
    s("8.18", "a good partner and wealth", "entanglements outside the marriage"),
    s("8.18", "riches and authority"),
    s("8.19", "partner, friends, children, and prosperity through favour from above"),
    s("8.19", "wide renown, friends, and happy, honoured work"),
    s("8.19", "riches and many comforts"),
    s("8.19", "enjoyment, wealth and splendour"),
  ],
  Saturn: [
    s("8.20", "in its own or exaltation sign a rank like that of a ruler or the head of a town", "in any other sign hardship in early life, want and idleness"),
    s("8.21", "later in life wealth, vehicles and enjoyment, away from the birthplace", "a lack of money and wrong turns earlier on"),
    s("8.21", "great intelligence, generosity and happiness with the partner", "inactivity and sorrow"),
    s("8.22", undefined, "unrest about home and vehicles, distance from the mother, and poor health in the early years"),
    s("8.22", undefined, "wandering, confusion, and strain over money and happiness"),
    s("8.22", "wealth, a hearty appetite and self-respect", "stubbornness, and opponents who press hard"),
    s("8.22", undefined, "strain in marriage, little money, and much moving about"),
    s("8.23", undefined, "want, harsh thoughts and being slighted by friends"),
    s("8.24", undefined, "low points in fortune, wealth and faith"),
    s("8.24", "the position of a ruler or minister, love of the land, bravery, riches and renown"),
    s("8.24", "lasting wealth, a good income, bravery and freedom from illness"),
    s("8.24", undefined, "want, bluntness and pressure from opponents"),
  ],
  Rahu: [
    s("8.25", "wealth and strength", "ailments of the head and face"),
    s("8.25", "wealth through people in power, a tender heart and happiness", "unclear speech, anger and ailments of the mouth"),
    s("8.25", "a strong will and wealth", "pride, and distance from brothers and sisters"),
    s("8.25", "friends, and happiness at times", "causing sorrow through unwise acts"),
    s("8.26", undefined, "hard-heartedness and stomach pain"),
    s("8.26", "wealth", "trouble from opponents"),
    s("8.26", undefined, "loss of money through affairs, separation and self-will"),
    s("8.26", undefined, "wrong acts and ailments ascribed to wind"),
    s("8.27", "the lead in a family, village or town", "contrary speech and unrighteous acts"),
    s("8.27", "fame and fearlessness", "being busy with other people's affairs"),
    s("8.27", "prosperity", "ear trouble"),
    s("8.27", undefined, "secret wrongdoing and heavy spending"),
  ],
  Ketu: [
    s("8.28", undefined, "ingratitude, unhappiness, gossip and loss of position"),
    s("8.28", undefined, "neglected learning, tight money, rough speech and dependence on others"),
    s("8.29", "strength, wealth, fame, and a happy life with the partner", "strain with a brother or sister"),
    s("8.29", undefined, "strain over land, vehicles and home, and living away from the birthplace"),
    s("8.30", undefined, "stomach ailments and ill will"),
    s("8.30", "generosity, the best qualities, lasting fame, firmness, authority and wishes fulfilled"),
    s("8.31", undefined, "being slighted, poor company and bowel ailments"),
    s("8.31", undefined, "separation from dear friends, quarrels and blocked undertakings"),
    s("8.32", undefined, "wrong turns, bad luck and fault-finding"),
    s("8.32", "energy, boldness and wide renown", "obstacles in the way of good works"),
    s("8.33", "savings, many good qualities, enjoyment and success in getting what is needed"),
    s("8.33", undefined, "secret wrongdoing, wasted money and eye ailments"),
  ],
}

/** Phaladeepika 19: the great period of each planet, by its own nature. */
export const PERIOD: Record<PlanetId, Saying> = {
  Sun: s("19.5-6, 19.18", "fame, success in business and devotion to duty", "trouble with the eyes, stomach or teeth, danger from fire, and distance from elders"),
  Moon: s("19.7, 19.19", "peace of mind, success in business, good food, ornaments and land", "misunderstandings, loss of money and ailments ascribed to wind"),
  Mars: s("19.9, 19.20", "gains through land, disputes, fire and people in power", "quarrels in the family, fever, blood and bile ailments, and losses"),
  Mercury: s("19.10, 19.24", "meetings with friends, praise from the learned, clever speech, land and wealth", "ailments ascribed to wind, heat and phlegm"),
  Jupiter: s("19.11, 19.22", "good deeds, children, honours, vehicles, friends and the fulfilment of wishes", "distance from elders, and ear or phlegm ailments"),
  Venus: s("19.12, 19.26", "comforts, vehicles, jewels, marriage, learning, and gains through trade, farming and travel", "anxiety, and separation from elders"),
  Saturn: s("19.13, 19.23", "gains through servants and older people, and cattle", "joint ailments, desertion by helpers, absence from home and sudden losses"),
  Rahu: s("19.14-15, 19.21", "wishes fulfilled, steady savings and renown, because it is joined with a benefic in a good house", "a troubled mind, scandal, loss of position and ailments that are hard to name"),
  Ketu: s("19.17, 19.25", undefined, "enemies, false blame, wounds, loss of wealth and absence from one's own country"),
}

/** Phaladeepika 20.2-13: the period of the lord of each house, when that lord is strong. */
export const LORD_PERIOD: Saying[] = [
  s("20.2", "a rise to eminence, a happy position in life, physical strength and growing prosperity"),
  s("20.3", "growth of the family, good meals, money earned by speaking, and approval in public"),
  s("20.4", "help from brothers and sisters, good news, courage, leadership and honour"),
  s("20.5", "vehicles, land, a new house, wealth, promotion and success in farming"),
  s("20.6", "the birth of a child, respect, an adviser's post and good works"),
  s("20.7", "victory over opponents, good health, generosity and prosperity"),
  s("20.8", "new clothes and jewels, happiness with the partner, family celebrations and pleasant journeys"),
  s("20.9", "debts cleared, one's own rise, an end to quarrels, and gains of livestock and helpers"),
  s("20.10", "lasting prosperity with the family, good deeds and favour from people in power"),
  s("20.11", "success in what one has begun, renown, a permanent position and great respect"),
  s("20.12", "an unbroken flow of wealth, meetings with relatives, helpers and happiness at home"),
  s("20.13", "much spending on good causes, good works and honours"),
]

/** Phaladeepika 14.2-9: the ailments tied to each planet, named mildly and without the verse's fears and curses. */
export const AILMENTS: Record<PlanetId, { areas: string; verse: string }> = {
  Sun: { areas: "fevers and heat, the eyes, the heart and the skin", verse: "14.2" },
  Moon: { areas: "sleep, phlegm, digestion and the blood", verse: "14.3" },
  Mars: { areas: "heat and thirst, the blood, the eyes, the throat and lungs, burns and injuries", verse: "14.4" },
  Mercury: { areas: "the mind and nerves, the voice, throat and nose, and the skin", verse: "14.5" },
  Jupiter: { areas: "the intestines, the ears, giddiness and phlegm", verse: "14.6" },
  Venus: { areas: "the eyes, the urinary tract and the reproductive organs", verse: "14.7" },
  Saturn: { areas: "wind ailments, the legs, weariness, the ribs and the belly", verse: "14.8" },
  Rahu: { areas: "palpitations, the skin, the legs and an unsettled mind", verse: "14.9" },
  Ketu: { areas: "no single ailment: the verse speaks of disputes and enemies", verse: "14.9" },
}

/** Phaladeepika 1.4: the parts of the body from the Lagna onwards. */
export const BODY = ["head", "face", "chest", "heart", "belly", "hips", "groin", "private parts", "thighs", "knees", "calves", "feet"] as const

/** Phaladeepika 2.29: the stone of each planet. For Rahu and Ketu the names in the Sanskrit verse are given. */
export const STONES: Record<PlanetId, { stone: string; sanskrit: string; substitute: string; day: string; image: string }> = {
  Sun: { stone: "Ruby", sanskrit: "Manikya", substitute: "red garnet", day: "Sunday", image: "Ruby" },
  Moon: { stone: "Pearl", sanskrit: "Mukta", substitute: "moonstone", day: "Monday", image: "Pearl" },
  Mars: { stone: "Red coral", sanskrit: "Vidruma", substitute: "carnelian", day: "Tuesday", image: "Red-Coral" },
  Mercury: { stone: "Emerald", sanskrit: "Marakata", substitute: "peridot", day: "Wednesday", image: "Green-Emerald" },
  Jupiter: { stone: "Yellow sapphire", sanskrit: "Pushparaga", substitute: "yellow topaz or citrine", day: "Thursday", image: "Yellow-Sapphire" },
  Venus: { stone: "Diamond", sanskrit: "Vajra", substitute: "white sapphire or zircon", day: "Friday", image: "White-Sapphire" },
  Saturn: { stone: "Blue sapphire", sanskrit: "Nila", substitute: "amethyst or lapis lazuli", day: "Saturday", image: "Blue-Sapphire" },
  Rahu: { stone: "Hessonite", sanskrit: "Gomeda", substitute: "orange garnet", day: "no weekday of its own", image: "Hessonite" },
  Ketu: { stone: "Cat's eye", sanskrit: "Vaidurya", substitute: "tiger's eye", day: "no weekday of its own", image: "Cats-Eye" },
}

/** What each sign lends to the Lagna or the Moon: plain descriptions from its element, mode and lord, written for Kalyan. */
export const SIGN_NATURE = [
  "quick to begin, direct and brave. Patience is what this sign has to learn",
  "steady, practical and fond of comfort. Change comes slowly, and what is built lasts",
  "curious, talkative and versatile. Many interests need one thread to hold them together",
  "caring, protective and tied to home and memory. Moods move like the tide",
  "proud, generous and made to lead. Recognition matters, and so does giving it to others",
  "careful, analytical and helpful. The eye for what is wrong needs an eye for what is right",
  "fair, sociable and drawn to balance and partnership. Decisions take time",
  "intense, private and persistent. Trust is given late, and then fully",
  "principled, optimistic and drawn to learning and far places. Details can be left behind",
  "patient, ambitious and hard-working. Success comes with time and structure",
  "independent, thoughtful and concerned with the many. Closeness to a few needs attention",
  "imaginative, kind and drawn to the spiritual. Clear limits protect this openness",
] as const
