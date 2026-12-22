import type { Content } from "../types"
import { aspects } from "./aspects"
import { numbers } from "./numbers"
import { planes } from "./planes"

const OWN = ["kalyan-themes"]

/** The built-in content. Raise the version whenever any wording or rule here changes: every report shows it. */
export const BUILT_IN: Content = {
  version: "2026.12-1",
  source: [
    { id: "kalyan-themes", title: "KALYAN's approved themes for the numbers 1 to 9 and the eight lines", note: "The list of traditional themes chosen for this calculator. The sentences are KALYAN's own wording of them. A numerologist hasn't reviewed them yet." },
    { id: "numerologist-in", title: "numerologist.in: Lo Shu Grid Calculator", url: "https://numerologist.in/lo-shu-grid-calculator/", note: "States the date-only rule (leave out zeros, write a repeated digit again) and names the same eight lines. Read on 22 December 2026." },
    { id: "magic-of-numbers", title: "Magic of Numbers: Our Numerology Method", url: "https://www.magicofnumbers.in/methodology", note: "Documents a grid made from the date's non-zero digits together with the Driver and Conductor. Read on 22 December 2026; its calculator adds both, also for single-digit days." },
    { id: "saxena", title: "Dr Gaurav Saxena: Lo Shu Grid Calculator", url: "https://www.astrodrgauravsaxena.com/calculators/lo-shu-grid-calculator", note: "Describes the usual themes of the nine numbers and says that methods differ between practitioners. Read on 22 December 2026." },
    { id: "astrotalk", title: "Astrotalk: Lo Shu Grid Calculator", url: "https://astrotalk.com/lo-shu-grid-calculator/report", note: "Describes the usual themes of present and missing numbers. Read on 22 December 2026." },
  ],
  method: [
    {
      id: "date-only", version: 1, name: "Date of birth only", enabled: true, adds: [], sources: ["numerologist-in"],
      summary: "Only the digits of your date of birth go into the grid. Driver and Conductor are shown beside it and read separately.",
      rules: ["Write the date as DDMMYYYY.", "Leave out every zero.", "Put each remaining digit in its own cell. A digit that comes twice is written twice.", "Cells that stay empty are the missing numbers.", "Driver and Conductor are not added to the grid."],
    },
    {
      id: "with-driver-conductor", version: 1, name: "Date of birth with Driver and Conductor", enabled: true, adds: ["driver", "conductor"], sources: ["magic-of-numbers"],
      summary: "The digits of your date of birth, and after them your Driver and your Conductor, one time each. Fewer cells stay empty than with the date alone.",
      rules: ["Write the date as DDMMYYYY.", "Leave out every zero.", "Put each remaining digit in its own cell. A digit that comes twice is written twice.", "Add the Driver once and the Conductor once, always, also for single-digit days.", "Cells that stay empty are the missing numbers."],
    },
  ],
  number: numbers,
  plane: planes,
  aspect: aspects,
  combination: [
    { id: "start-without-frame", title: "A strong start that needs a frame", when: { present: [1], missing: [4] }, text: "One gives you the push to begin, while the place for order is empty. Together they describe somebody who sets off quickly and improvises on the way. A short list of steps before you start keeps the energy without losing the end.", sources: OWN },
    { id: "order-without-ideas", title: "Method in search of an idea", when: { present: [4], missing: [3] }, text: "The frame is there and the place for play is empty. You may be excellent at improving what exists, and hesitant when the page is blank. Borrow a first idea from somebody and make it better.", sources: OWN },
    { id: "ideas-without-order", title: "Ideas looking for a home", when: { present: [3], missing: [4] }, text: "Imagination is present and order is missing, so ideas may live in many places at once. One notebook, always the same one, is a surprisingly complete answer.", sources: OWN },
    { id: "results-without-pause", title: "Results without a pause", when: { repeated: [8], missing: [7] }, text: "A repeated eight drives towards results and there is no seven to slow it down. Much gets done, and its lessons are easily missed. Put a short review at the end of each project before the next begins.", sources: OWN },
    { id: "drive-without-centre", title: "Drive around an open centre", when: { repeated: [8], missing: [5] }, text: "Ambition is strong while the centre of the grid is open. You may push on when a change of direction would be cheaper. Agree with yourself beforehand on what would make you stop.", sources: OWN },
    { id: "care-without-words", title: "Care that goes unspoken", when: { present: [6], missing: [2] }, text: "You take responsibility for others, while reading their moods takes more effort. Your help may be practical when a listening ear was wanted. Ask which of the two is needed.", sources: OWN },
    { id: "feeling-without-voice", title: "Feeling more than you say", when: { present: [2], missing: [1] }, text: "You sense a great deal and have less practice in putting yourself forward. Others may think you agree when you are being considerate. One clear sentence early on prevents a long silence later.", sources: OWN },
    { id: "ideals-without-ledger", title: "Large aims, small print", when: { present: [9], missing: [8] }, text: "The aim is large and the managing number is missing. The purpose is clear to you, and the cost or the schedule less so. Work with somebody who enjoys the small print.", sources: OWN },
    { id: "ideals-and-self", title: "An aim and the voice for it", when: { present: [1, 9] }, text: "One and nine stand at the two ends of the middle column: you, and the purpose. Everybody born in the 1900s has both from the year alone, so this says something about a generation as well. What is yours is the way the other numbers connect them.", sources: OWN },
    { id: "depth-and-care", title: "Quiet helpfulness", when: { present: [6, 7] }, text: "Reflection and care stand together in the action column. This is read as help that has been thought about: seldom loud, usually useful. Let people know when you need the time alone that makes it possible.", sources: OWN },
    { id: "feeling-and-result", title: "A soft hand with firm goals", when: { present: [2, 8] }, text: "Two and eight stand at the ends of one diagonal. Tact and drive can correct each other here: you can want a result and still notice what it costs people.", sources: OWN },
    { id: "driver-four-missing", title: "Living with order that isn't in the date", when: { driver: [4], missing: [4] }, text: "Your Driver is four, reached by adding the digits of your day, while the grid itself holds no four. The wish for order may be stronger than the habit. Small routines are worth more to you than big systems.", sources: OWN },
    { id: "driver-five-missing", title: "Seeking balance from the outside in", when: { driver: [5], missing: [5] }, text: "Your Driver is five, reached by adding the digits of your day, while the centre of the grid is empty. Freedom may matter greatly to you, and choosing may still be hard. Decide on a small scale, and often.", sources: OWN },
    { id: "driver-seven-missing", title: "A thinker in motion", when: { driver: [7], missing: [7] }, text: "Your Driver is seven, reached by adding the digits of your day, while the grid holds no seven. You may long for depth and seldom make time for it. Ten quiet minutes a day are a good beginning.", sources: OWN },
  ],
  template: [
    { id: "opening-focus", text: "Your grid holds {presentCount} of the nine numbers. The most weight lies on {dominant}, which appears {dominantCount} times. Its theme, {dominantEssence}, sounds loudest in this pattern." },
    { id: "opening-even", text: "Your grid holds {presentCount} of the nine numbers, and none of them appears more than once. No single note is louder than the others, so the lines between the numbers say more here than any one of them." },
    { id: "opening-several", text: "Your grid holds {presentCount} of the nine numbers. {dominantList} share the most weight, each appearing {dominantCount} times. Their themes meet here: {dominantEssence}. A good part of this pattern is about giving each its time." },
    { id: "pair-same", text: "Driver and Conductor are both {driver}. The way you begin and the direction you are read as growing towards are the same: {driverEssence}. This makes for a clear profile, and also for a habit of solving everything in one way." },
    { id: "pair", text: "Your Driver {driver} describes how you tend to begin things: with {driverEssence}. Your Conductor {conductor} describes the direction the tradition sees you growing in: towards {conductorEssence}. Where the two differ, the first usually shows in daily life and the second in what matters over the years." },
    { id: "pair-grounded", text: "The grid supports this: {inGrid}, so the quality has something to build on." },
    { id: "pair-open", text: "The grid doesn't hold {notInGrid} itself, so this quality is read as something you reach for more than something you were handed." },
    { id: "lines-complete", text: "Complete in your grid: {lines}. Three connected numbers are read as a quality that works without much thought, so this is where you can lean when other things are unsettled." },
    { id: "lines-none", text: "No line is complete. That is common, and the tradition doesn't read it as a weakness. It suggests that your qualities work side by side and need a deliberate link." },
    { id: "lines-near", text: "{count} lines are one number short of being complete: {lines}." },
    { id: "key-one", text: "One missing number stands out. {key} would complete {lines}, so attention to {keyEssence} is likely to do more for the whole pattern than work on any other gap." },
    { id: "key-several", text: "{keys} would each complete the same number of lines. Begin with the one whose theme sounds most familiar to you: {keyEssence}." },
    { id: "tension", text: "The strongest pull runs along the {line}. {strong} is repeated there while {weak} is missing, so {strongEssence} may do work that {weakEssence} would do more easily. When you feel stuck, ask which of the two the moment needs." },
    { id: "no-missing", text: "No number is missing. The tradition reads a full grid as many qualities to hand, and the task as choosing between them." },
    { id: "closing", text: "Taken together: lean on {lean}, give {grow} a regular place in your week, and treat the rest of this report as questions to test against your own experience." },
    { id: "closing-full", text: "Taken together: lean on {lean}, and treat the rest of this report as questions to test against your own experience." },
  ],
  recommendation: [
    { id: "many-missing", title: "Choose one gap, not all of them", when: { missing: [4, 5, 7] }, text: "Several qualities are missing at once here, order, balance and reflection among them. Take one for a month. Ten minutes at the same time each day will touch all three.", sources: OWN },
    { id: "practical-base", title: "Put your practical strength to work", when: { complete: ["practical"] }, text: "Your practical row is complete. Take something you do well every day and teach it to one person. Explaining it will show you what is really skill and what is habit.", sources: OWN },
    { id: "mental-base", title: "Take a thought outside", when: { complete: ["mental"] }, text: "Your mental row is complete. Choose one conclusion you have reached and test it in the open this week, with a person or with a small trial.", sources: OWN },
    { id: "emotional-base", title: "Share what you understand", when: { complete: ["emotional"] }, text: "Your emotional row is complete. Tell somebody close one thing you have understood about yourself this year, and ask what they have noticed.", sources: OWN },
    { id: "will-base", title: "Aim your determination", when: { complete: ["will"] }, text: "Your will column is complete. Give it one aim for the next three months and write down what you will leave alone for it.", sources: OWN },
    { id: "action-base", title: "Keep some action for yourself", when: { complete: ["action"] }, text: "Your action column is complete, and deeds for others come easily. Reserve one step a week for a wish of your own.", sources: OWN },
    { id: "thought-base", title: "From plan to trial", when: { complete: ["thought"] }, text: "Your thought column is complete. For your next plan, set the date of the first trial before you write the second page.", sources: OWN },
    { id: "no-emotional", title: "A place for feelings", when: { empty: ["emotional"] }, text: "The whole emotional row is open. Once a week, tell a person you trust about one good and one difficult moment. Five minutes are enough.", sources: OWN },
    { id: "no-action", title: "Smaller next steps", when: { empty: ["action"] }, text: "The whole action column is open. Write next steps so small that they can't be postponed: \"open the file\", \"find the number\".", sources: OWN },
    { id: "no-thought", title: "A page before you start", when: { empty: ["thought"] }, text: "The whole thought column is open. Before anything that takes longer than a day, fill one page: what, why, first step, last step.", sources: OWN },
  ],
  // Empty on purpose: no traditional remedy has been checked against a source yet. Editors can add them.
  remedy: [],
}
