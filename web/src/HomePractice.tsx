import { useState } from "react";
import { ArrowRight, Check, NotebookPen, RotateCcw } from "lucide-react";
import { templates } from "./noteTemplates";

const samples = [
  [
    "A weighted mean gives some observations more influence than others.",
    "The final exam counts twice as much as a quiz.",
    "When would a simple average give the wrong impression?",
  ],
  [
    "A weight describes how much a value contributes to a result.",
    "Equal weights give the ordinary arithmetic mean.",
    "A final worth 60% has a weight of 0.6.",
  ],
  [
    "A quiz counts for 40% and a final for 60%. What grade do scores of 70 and 90 produce?",
    "Multiply each score by its weight, then add: 70 × 0.4 + 90 × 0.6 = 82.",
    "The result is closer to 90 because the final has more weight.",
  ],
];
const cards = [
  {
    question: "Why is the weighted grade closer to the final exam score?",
    answer:
      "The final contributes 60% of the grade. Each point on the final counts more than a point on the quiz.",
  },
  {
    question: "What happens if the two scores have equal weights?",
    answer:
      "The weighted grade becomes the ordinary mean. For scores of 70 and 90, that gives 80.",
  },
];

export function HomePractice() {
  const [active, choose] = useState(2);
  const [drafts, setDrafts] = useState(() =>
    samples.map((values) => [...values]),
  );
  const [queue, setQueue] = useState([0, 1]);
  const [shown, reveal] = useState(false);
  const template = templates[active];
  const card = cards[queue[0]];
  function answer(again: boolean) {
    setQueue(([first, ...rest]) => (again ? [...rest, first] : rest));
    reveal(false);
  }
  return (
    <>
      <section
        className="homeWrap studyTools captureLab"
        aria-labelledby="capture-heading"
      >
        <div className="studyIntro">
          <h2 id="capture-heading">
            One idea, <em>three ways to write it.</em>
          </h2>
          <p>
            Follow a lecture, define a concept, or work through a problem.
            Switch outlines and edit this sample from a statistics class.
          </p>
        </div>
        <div className="templateDesk">
          <div
            className="outlinePicker"
            role="group"
            aria-label="Sample note template"
          >
            {templates.map((t, i) => (
              <button
                key={t.name}
                aria-pressed={i === active}
                onClick={() => choose(i)}
              >
                {t.name}
              </button>
            ))}
          </div>
          <article className="notebookPage">
            <header>
              <NotebookPen aria-hidden="true" />
              <h3>Weighted averages</h3>
            </header>
            {template.sections.map((section, i) => (
              <label key={section}>
                <span>{section}</span>
                <textarea
                  rows={2}
                  maxLength={800}
                  value={drafts[active][i]}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDrafts((rows) =>
                      rows.map((row, r) =>
                        r === active
                          ? row.map((value, c) => (c === i ? next : value))
                          : row,
                      ),
                    );
                  }}
                />
              </label>
            ))}
          </article>
        </div>
      </section>
      <section className="practiceBand" aria-labelledby="practice-heading">
        <div className="homeWrap practiceGrid">
          <div className="studyIntro">
            <h2 id="practice-heading">
              What <em>stuck?</em>
            </h2>
            <p>
              Try recalling the weighted-average example. Reveal each answer,
              then send a tricky card to the back of the queue.
            </p>
          </div>
          <div className="recallDemo">
            <div className="recallMeter" aria-hidden="true">
              {cards.map((_, i) => (
                <i
                  key={i}
                  className={i < cards.length - queue.length ? "filled" : ""}
                />
              ))}
            </div>
            <div aria-live="polite" aria-atomic="true">
              {card ? (
                <>
                  <small>
                    {queue.length} of {cards.length} cards remaining
                  </small>
                  <h3>{card.question}</h3>
                  {shown && <p>{card.answer}</p>}
                </>
              ) : (
                <>
                  <small>Practice complete</small>
                  <h3>Both connections recalled.</h3>
                  <p>
                    In your workspace, choose Tomorrow or Next week to put the
                    topic back on your review schedule.
                  </p>
                </>
              )}
            </div>
            <div className="practiceActions">
              {card ? (
                shown ? (
                  <>
                    <button onClick={() => answer(true)}>
                      <RotateCcw />
                      Try again later
                    </button>
                    <button className="primary" onClick={() => answer(false)}>
                      <Check />
                      Remembered
                    </button>
                  </>
                ) : (
                  <button onClick={() => reveal(true)}>
                    Reveal answer
                    <ArrowRight />
                  </button>
                )
              ) : (
                <button
                  onClick={() => {
                    setQueue([0, 1]);
                    reveal(false);
                  }}
                >
                  <RotateCcw />
                  Repeat practice
                </button>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
