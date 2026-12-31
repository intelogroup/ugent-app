/**
 * Clea's static copy — kept in a pure module so the greeting is testable
 * without importing the agent context (which pulls the ai SDK).
 *
 * The greeting states what Clea actually does today (harness-core PR #6,
 * show_image PR #7): she teaches from First Aid / Pathoma / the bank,
 * grades only through the bank key, and can show a question's figure.
 * Character per Jim's ruling: concise, precise, fact-giving — no hype,
 * no "coming soon" (the pre-build placeholder this replaced).
 */
export const CLEA_GREETING =
  "Hi, I'm Clea. Ask me to explain a topic, quiz you from the bank, or grade your answer — I check answers against the bank's key, and I can show a question's figure when it has one.";
