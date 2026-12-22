# Learning progress

`/education/test` shows a signed-in person's own progress. Guests see the introduction and can try the first test;
nothing of theirs is saved.

| Where | What |
|---|---|
| `lib/education/course.ts` | The 16 stages, their reading from the library, and how progress is worked out |
| `lib/server/education/questions.ts` | The questions with their answers. Server only |
| `lib/education/actions.ts` | Marking a lesson as read, handing in a test |
| `lib/server/education/progress.ts` | Reading your own progress |
| `/education/test/Roadmap/[stage]` | One stage: reading, test, your earlier results |
| `supabase/migrations/20261222110000_education_progress.sql` | Tables `education_lessons`, `education_attempts` |

## Rules

- Every test has 6 questions; 4 right answers pass. A test opens when the one before it is passed.
- A stage is complete when its test is passed and all its reading is marked as read.
- Everything shown is worked out from saved attempts and lessons. With none, the page says so.
- The server grades. Right answers reach the browser only after a test is handed in, and only the server's own key can
  save a result, so a browser can't send itself a score.
- Nobody else can read a person's marks: there is no function that returns another person's, and the tables are closed.
- Days in a row are counted in Indian time and end after a day without learning.

The questions were written from the site's own library. **An astrologer should review them** before they are used as
more than practice. When a question changes, earlier results keep the score they had.
