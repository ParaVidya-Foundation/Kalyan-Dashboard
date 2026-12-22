import type { PlaneItem } from "../types"

const sources = ["numerologist-in", "kalyan-themes"]

/** The eight lines of the approved method, in its order. */
export const planes: PlaneItem[] = [
  {
    id: "mental", name: "Mental plane", numbers: [4, 9, 2], theme: "Thinking, memory and planning",
    meaning: "The top row. Four brings order, nine brings the wide view, two brings attention to people. Together they are read as the way you take things in and hold on to them.",
    complete: "With the whole row filled, thinking is read as one of your anchors: you can plan, see the purpose, and consider the people involved in the same breath.",
    partial: "The row is partly filled, so thinking is read as strong in some directions and more effortful in others. The empty cell shows what to add on purpose when you plan.",
    empty: "No number of this row is in your grid. The tradition doesn't read that as a lack of intelligence, but as learning by doing instead of planning ahead.",
    strengths: "Memory, foresight, joining facts to a purpose", challenges: "Planning instead of beginning, or thinking on behalf of others",
    suggestion: "Give important decisions a page: the steps, the reason, and who is affected. One line for each is enough.", sources,
  },
  {
    id: "emotional", name: "Emotional plane", numbers: [3, 5, 7], theme: "Feelings and inner life",
    meaning: "The middle row. Three expresses, five balances, seven reflects. Together they are read as the path a feeling takes from inside to outside.",
    complete: "With the whole row filled, inner life is read as connected: feelings can be understood, kept in balance and put into words.",
    partial: "The row is partly filled. Feelings are there, and one part of their way (saying, steadying or understanding them) asks for more care.",
    empty: "No number of this row is in your grid. The tradition reads feelings that are lived in private and seldom discussed, often to the surprise of people close by.",
    strengths: "Empathy with oneself, resilience, inner honesty", challenges: "Living mostly inside, or being carried off by a mood",
    suggestion: "Once a day, finish the sentence \"today I felt … because …\". On paper or aloud both count.", sources,
  },
  {
    id: "practical", name: "Practical plane", numbers: [8, 1, 6], theme: "Work and everyday matters",
    meaning: "The bottom row. Eight organises, one begins, six looks after. Together they are read as skill with the things of daily life: work, money, home.",
    complete: "With the whole row filled, practical life is read as a strong base: you begin, manage and care for what you have built.",
    partial: "The row is partly filled. Daily matters go well in one respect and get postponed in another. The empty cell names the part to hand to a routine.",
    empty: "No number of this row is in your grid. The tradition reads interests that lie beyond the everyday, so simple systems for home and money are a real help.",
    strengths: "Reliability, a sense of value, getting things done", challenges: "Being busy for its own sake, or forgetting to rest",
    suggestion: "Pick one hour a week for the practical side: bills, repairs, food, calendar. Same day, same hour.", sources,
  },
  {
    id: "thought", name: "Thought plane", numbers: [4, 3, 8], theme: "Ideas and planning",
    meaning: "The left column. Four gives method, three gives the idea, eight gives the result. Together they are read as the way a plan grows.",
    complete: "With the whole column filled, ideas are read as well founded: you can imagine a thing, order the steps and see it through to use.",
    partial: "The column is partly filled. Either ideas come without a frame, or there is a frame waiting for ideas. The empty cell shows which.",
    empty: "No number of this column is in your grid. The tradition reads somebody who reacts well in the moment and plans little beforehand.",
    strengths: "Turning ideas into workable plans", challenges: "Perfecting the plan instead of testing it",
    suggestion: "Test a plan while it is still small: one page, one trial, one opinion from outside.", sources,
  },
  {
    id: "will", name: "Will plane", numbers: [9, 5, 1], theme: "Determination",
    meaning: "The middle column. One is the self, five the balance, nine the aim. Together they are read as the strength to keep to a direction.",
    complete: "With the whole column filled, determination is read as steady: you know what you want, adjust on the way and keep the aim in sight.",
    partial: "The column is partly filled. The wish is there; the push, the balance or the aim asks for support. The empty cell shows which one.",
    empty: "No number of this column is in your grid. This can only happen with some dates from 2000 on, and is read as going with the moment instead of forcing it.",
    strengths: "Persistence, inner direction", challenges: "Stubbornness, or carrying on out of pride",
    suggestion: "Write your aim down with a date for looking at it again. Until that date, don't reopen the question.", sources,
  },
  {
    id: "action", name: "Action plane", numbers: [2, 7, 6], theme: "Execution",
    meaning: "The right column. Two notices, seven considers, six serves. Together they are read as the way decisions become deeds.",
    complete: "With the whole column filled, action is read as considered and useful: you see what is needed, think it over and do it.",
    partial: "The column is partly filled. Action comes easily at one stage and stalls at another: noticing, weighing up, or carrying through.",
    empty: "No number of this column is in your grid. The tradition reads much energy that waits for a clear occasion. A fixed next step helps more than motivation.",
    strengths: "Doing what helps, at the right moment", challenges: "Acting for everybody else first, or waiting to feel ready",
    suggestion: "Close every plan with one deed that takes less than ten minutes, and do it the same day.", sources,
  },
  {
    id: "golden", name: "Golden Yog", numbers: [4, 5, 6], theme: "Recognition and achievement",
    meaning: "The diagonal from top left to bottom right. Method, balance and responsibility meet. This tradition links the line with recognition earned through effort.",
    complete: "With the whole diagonal filled, the tradition reads work that gets noticed because it is steady and serves others. It describes a tendency. It is no promise of success.",
    partial: "The diagonal is partly filled. The tradition would say recognition grows with the missing quality: method, flexibility or care.",
    empty: "No number of this diagonal is in your grid. The tradition reads somebody who doesn't work for applause, and who may need to tell others what they did.",
    strengths: "Steady effort that others can rely on", challenges: "Tying one's worth to praise",
    suggestion: "Keep a short list of what you finished each month. Use it when you ask for something you deserve.", sources,
  },
  {
    id: "silver", name: "Silver Yog", numbers: [2, 5, 8], theme: "Property and assets",
    meaning: "The diagonal from top right to bottom left. Tact, balance and management meet. This tradition links the line with property and with looking after what one has.",
    complete: "With the whole diagonal filled, the tradition reads a good hand for building things up over time together with others. It says nothing about how much you will own.",
    partial: "The diagonal is partly filled. The tradition would strengthen the missing quality before large commitments: listening, balance or overview.",
    empty: "No number of this diagonal is in your grid. The tradition reads little attachment to possessions, so advice from outside is worth having for big purchases.",
    strengths: "Patience with long-term goals", challenges: "Holding on for the sake of holding on",
    suggestion: "Before any large purchase, sleep on it twice and ask one person who gains nothing from it.", sources,
  },
]
