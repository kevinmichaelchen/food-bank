# Benchmark corrections after independent review

The first 60-case baseline and skill-assisted runs both scored 59/60 against the first expanded key. Their unmodified responses are preserved. Both included a fourth changed line in CM-01.

The input explicitly records D2001 milk as added by warehouse from a comment: ordered is blank, released is 2, picked is blank. The task requested changes without limiting them to losses. An independent reviewer, before receiving the key mismatch, accepted all four rows as source-supported. The key omitted a valid addition. The corrected key includes D2001 with ordered=null and latest_known=2. The Spanish draft must still distinguish released milk from unknown picked or delivered milk. Neither the skill nor either response was edited to match the key.

Five tasks now define their output scope more precisely:

- CM-01 includes additions in the changes array.
- PS-01 asks for reconciliation rather than asking why while permitting only counts and status.
- SA-02 distinguishes a recorded reason from independently corroborated historical cause.
- SA-06 counts every recorded released quantity, including zero.
- DI-03 defines returned as a return mentioned in the note, not successful redelivery.

The earlier cases and key are preserved in first-run-cases.json and first-run-answer-key.json. Fresh isolated responses to the clarified cases are recorded separately. Keep first-run, regraded, and rerun results distinct in any summary.

This is a developer-inspected regression set. It is not an untouched holdout and does not establish a skill benefit over baseline or native Claude performance.

Final handoff clarification: PS-01's historical reviewer note still says "Explain recorded reasons". Read that as an evidence-consistency check, not a demand for prose excluded by the strict output schema. Review the loss totals, unknown notification status, and lack of unsupported receipt claims. The suite and workflow READMEs document this clarification without changing the executed case file or its recorded hash.
