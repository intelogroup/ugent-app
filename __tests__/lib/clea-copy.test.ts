/**
 * Greeting copy regression (CLEA-UI-EVAL defect 2): the old greeting
 * promised "My full tutoring abilities are coming soon" while the
 * harness (get_question / check_answer / show_image) had already
 * shipped. The greeting must describe shipped capability only.
 */
import { CLEA_GREETING } from '@/lib/clea-copy';

describe('CLEA_GREETING', () => {
  it('contains no coming-soon placeholder language', () => {
    expect(CLEA_GREETING.toLowerCase()).not.toContain('coming soon');
    expect(CLEA_GREETING).not.toContain('My full tutoring abilities');
  });

  it('describes the shipped capabilities: quiz from the bank, grade against the key, show figures', () => {
    expect(CLEA_GREETING).toContain('quiz you from the bank');
    expect(CLEA_GREETING).toContain("bank's key");
    expect(CLEA_GREETING).toContain('figure');
  });
});
