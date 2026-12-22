import type { Digit } from "../lo-shu"
import type { Item, SectionId } from "../types"

type Says = readonly [n: Digit, present: string, repeated: string, missing: string]
const aspect = (id: string, section: SectionId, order: number, title: string, ...readings: Says[]): Item<"aspect"> => ({
  id, section, order, title, sources: ["kalyan-themes"],
  readings: readings.map(([n, present, repeated, missing]) => ({ n, present, repeated, missing })),
})

/** For each part of life: which numbers are read, and what is said for each state of each number. */
export const aspects: Item<"aspect">[] = [
  aspect("communication", "personality", 1, "Communication",
    [1, "You can say what you think, and it usually comes across as meant.", "You have a strong wish to be heard, so others may wait for their turn.", "Your own wishes may go unsaid until somebody asks for them directly."],
    [3, "Pictures, stories and humour come to hand when you explain something.", "Ideas and words arrive together, sometimes faster than a listener can follow.", "Lively talk about yourself can take effort. Writing first may help."]),
  aspect("emotional-responses", "personality", 2, "Emotional responses",
    [2, "You notice moods early and tend to answer them gently.", "Moods around you get in easily, and need time to settle again.", "You may notice late that a remark has hurt, whether it was yours or somebody else's."],
    [5, "After a shock you find your balance again fairly quickly.", "Feelings change fast, and strong ones ask for something to do.", "Head and heart may pull in different directions for a while before you settle."]),
  aspect("thinking-decisions", "personality", 3, "Thinking and decision-making",
    [7, "You like to understand the reason before you agree.", "You go deep, and may keep examining a choice after it has been made.", "You tend to decide on the go and work out the reasons later."],
    [9, "You ask what a choice is for, and whether it is fair.", "Principles weigh heavily, and compromise can feel like giving in.", "You judge by what is near and concrete, which keeps decisions simple."]),
  aspect("discipline-execution", "personality", 4, "Discipline and execution",
    [4, "Steps and routines help you, and you can keep to them.", "You hold to a method firmly, even on days that call for another one.", "You work in bursts. A fixed time does more for you than a strict plan."],
    [8, "You keep sight of the result while the work is going on.", "You push hard towards results and can find it difficult to stop.", "Long projects need visible milestones, or interest fades."]),
  aspect("social-life", "personality", 5, "Dealing with other people",
    [5, "You meet new people easily and adjust to different circles.", "You enjoy company and variety, and may be hard to pin down.", "You may prefer familiar company to a room full of strangers."],
    [6, "People come to you because you take their concerns seriously.", "You take on a lot for others, at times more than they expect.", "You may need a reminder that others would welcome a small gesture."]),

  aspect("leadership", "career", 1, "Leadership and management",
    [1, "Taking the lead comes naturally when a task has no owner.", "You like to set the direction yourself, so sharing decisions is worth practising.", "You may lead better by example than by announcement. Say aloud when something is yours."],
    [8, "You can hold people, time and cost together in one plan.", "You aim high for the team. Say what is good before you say what is missing.", "Overview is easier with a tool: a board, a table, or a colleague who likes numbers."]),
  aspect("creative-work", "career", 2, "Creativity and communication at work",
    [3, "Work that lets you explain, design or teach suits this pattern.", "You bring many ideas. Agree with a partner on which ones get finished.", "You may leave the creative part to others. Short trial versions make it easier to join in."]),
  aspect("organisation", "career", 3, "Practical organisation",
    [4, "Colleagues can rely on your order and your sense of time.", "Your systems are thorough. Check now and then whether people still need every step.", "A shared checklist makes up for what routine doesn't give you."]),
  aspect("work-habits", "career", 4, "Work habits",
    [5, "You stay calm when plans change.", "You need variety. Two kinds of task a day are better than one.", "Switching between tasks costs you energy, so group similar ones."],
    [7, "Quiet time for thinking makes your work noticeably better.", "You prefer to work alone. Agree on fixed moments to show progress.", "You learn most by doing. Add a short look back at the end."]),
  aspect("professional-growth", "career", 5, "Where to develop",
    [2, "Your feel for people is an asset in negotiation and teamwork.", "You sense tension early. Learn to name it calmly and not to carry it.", "Ask for feedback more often than feels necessary. It fills in what you may not notice."],
    [9, "Work with a purpose you believe in will hold you longest.", "You ask much of an organisation. Look for one value you share, not for all of them.", "Ask from time to time who benefits from your work in the end. It helps with motivation."]),

  aspect("closeness", "relationships", 1, "Feelings and closeness",
    [2, "You show understanding, and you hope to be understood without a long explanation.", "Closeness matters a great deal. Say what hurt you before you withdraw.", "You may show care in deeds and overlook hints. Ask people close to you to be direct."],
    [7, "You need quiet hours. They are part of the bond and not a step away from it.", "You share your inner life with very few people. Let them know how much they matter.", "You are easy to be with in everyday life. Deep talks need an invitation."]),
  aspect("talking-together", "relationships", 2, "Talking together",
    [3, "Humour and shared interests keep conversation alive.", "You have a lot to tell. Leave gaps in which the other person can begin.", "A walk or a shared task makes talking easier than sitting face to face."],
    [1, "You say what you want, which gives others something to go on.", "You argue your view with energy. Ask one question for each point you make.", "Practise the sentence \"I would like\". People close to you will probably be relieved."]),
  aspect("family", "relationships", 3, "Family and responsibility",
    [6, "Family duties are something you take on without being asked.", "You carry a large share. Hand over one duty for good, not only for a week.", "Responsibility at home is easier when it is agreed on and written down."]),
  aspect("cooperation", "relationships", 4, "Working things out",
    [5, "You can give way without feeling that you have lost.", "You like open ends. Others may need to know what has been agreed.", "In a dispute, take a break before you answer. The middle ground is easier to see later."],
    [9, "You try to be fair, also when you are angry.", "You expect a great deal of the people you love. Tell them what they already do well.", "Asking \"how does it look from your side?\" widens the picture."]),

  aspect("financial-order", "money", 1, "Organisation and discipline",
    [4, "Keeping records suits you. A simple plan will probably be followed.", "You plan carefully. Leave some room for the unplanned.", "Let routines do the work: fixed transfers, one folder, one day a month."],
    [8, "You have a feel for cost and value.", "You think big about money and results. Put a limit in writing before you begin.", "Look at your figures weekly, for a few minutes. Regularity matters more than detail."]),
  aspect("material-goals", "money", 2, "Material goals",
    [6, "Spending often goes to home and family, and that is where it satisfies you.", "You may give more than you planned. Decide on a yearly amount for others.", "Goals for home and security are easier to keep when they are shared with somebody."],
    [1, "You like to decide about your own money.", "You decide alone and quickly. For large sums, ask one other person first.", "Say clearly what your work is worth, and prepare the sentence beforehand."]),
  aspect("planning-ahead", "money", 3, "Planning and change",
    [5, "You can adjust a plan without giving it up.", "New chances attract you. Wait two days before you say yes.", "Changes unsettle plans. Keep a small reserve so that you needn't decide in a hurry."]),

  aspect("learning-style", "learning", 1, "How you learn",
    [3, "You learn by talking, drawing and trying to explain.", "You take up many subjects. Finish one short course before the next.", "Learning with somebody else brings out questions you might not ask alone."],
    [4, "A steady timetable helps you to remember.", "You prepare thoroughly. Begin the exercise before you feel ready.", "Short sessions, often repeated, work better for you than long evenings."]),
  aspect("analysis", "learning", 2, "Analysis and reflection",
    [7, "You ask good questions and stay with them.", "You could study a subject for years. Set a point at which you use it.", "Write down what you noticed. Your insights come in passing and are easily lost."]),
  aspect("meaning", "learning", 3, "Spirituality and meaning",
    [9, "You look for a meaning that also includes other people.", "Ideals move you strongly. Give them a small, regular practice.", "Meaning may lie in what is close to you: a craft, a garden, a person."],
    [2, "Shared practice, such as singing, prayer or silence in company, may speak to you.", "You are deeply moved by atmosphere. Choose carefully where you spend your time.", "Practices with a clear form may suit you better than those that ask for mood."]),
]
