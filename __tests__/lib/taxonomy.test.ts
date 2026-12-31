/**
 * Taxonomy read-layer dedupe (UI revamp foundations).
 * Pure logic: canonical labels for the UI, stored-spelling expansion for the
 * query path. The invariant that matters: expansion is always a superset of
 * the input, so canonicalization can never hide a question.
 */
import {
  labelKey,
  canonicalSubject,
  canonicalSystemLabel,
  canonicalLabelList,
  expandSubject,
  expandSystem,
  expandLabelParam,
} from '@/lib/taxonomy';
import { normalizeDiseaseName } from '@/lib/curriculum/disease-reference';

describe('labelKey', () => {
  it('is insensitive to case, whitespace and separator dress', () => {
    expect(labelKey('  Hematology   Oncology ')).toBe(labelKey('hematology-oncology'));
    expect(labelKey('Biostatistics & Epidemiology')).toBe('biostatistics and epidemiology');
  });
});

describe('canonicalSubject', () => {
  it('merges the Biostatistics variants into the canonical discipline name', () => {
    expect(canonicalSubject('Biostatistics')).toBe('Biostatistics & Epidemiology');
    expect(canonicalSubject('Epidemiology')).toBe('Biostatistics & Epidemiology');
    expect(canonicalSubject('Epidemiology & Biostatistics')).toBe('Biostatistics & Epidemiology');
  });

  it('is idempotent on the canonical itself', () => {
    expect(canonicalSubject('Biostatistics & Epidemiology')).toBe('Biostatistics & Epidemiology');
    expect(canonicalSubject('Hematology & Oncology')).toBe('Hematology & Oncology');
  });

  it('merges Hematology & Oncology separator/casing variants', () => {
    expect(canonicalSubject('Hematology/Oncology')).toBe('Hematology & Oncology');
    expect(canonicalSubject('hematology-oncology')).toBe('Hematology & Oncology');
    expect(canonicalSubject('Hemato-Oncology')).toBe('Hematology & Oncology');
  });

  it('leaves unmapped labels in their stored spelling', () => {
    expect(canonicalSubject('Behavioral Science')).toBe('Behavioral Science');
    expect(canonicalSubject('  Pharmacology ')).toBe('Pharmacology');
  });
});

describe('canonicalSystemLabel', () => {
  it('uses the pinned SYSTEM_NORMALIZE vocabulary', () => {
    expect(canonicalSystemLabel('Respiratory System')).toBe('Respiratory');
    expect(canonicalSystemLabel('Respiratory')).toBe('Respiratory');
    expect(canonicalSystemLabel('Cardiovascular System')).toBe('Cardiovascular');
    expect(canonicalSystemLabel('Vascular System')).toBe('Cardiovascular');
  });
});

describe('canonicalLabelList', () => {
  it('collapses duplicate subjects to one display label', () => {
    const out = canonicalLabelList(
      ['Biostatistics', 'Biostatistics & Epidemiology', 'biostatistics', 'Hematology/Oncology', 'Hematology & Oncology'],
      'subject',
    );
    expect(out).toEqual(['Biostatistics & Epidemiology', 'Hematology & Oncology']);
  });

  it('collapses case-variant duplicates of unmapped labels, preferring mixed case', () => {
    const out = canonicalLabelList(
      ['HEALTHCARE DELIVERY AND MEDICAL ERRORS', 'Healthcare Delivery and Medical Errors'],
      'subject',
    );
    expect(out).toEqual(['Healthcare Delivery and Medical Errors']);
  });

  it('collapses system spelling variants to the canonical system', () => {
    const out = canonicalLabelList(['Respiratory System', 'Respiratory, Gastrointestinal', 'RESPIRATORY'], 'system');
    expect(out).toEqual(['Respiratory']);
  });

  it('drops blanks and sorts', () => {
    expect(canonicalLabelList(['', '  ', 'Pharmacology', 'Anatomy'], 'subject')).toEqual([
      'Anatomy',
      'Pharmacology',
    ]);
  });
});

describe('expansion (query path)', () => {
  it('a canonical subject expands to every attested stored spelling', () => {
    const out = expandSubject('Biostatistics & Epidemiology');
    expect(out).toContain('Biostatistics & Epidemiology');
    expect(out).toContain('Biostatistics');
    expect(out).toContain('Epidemiology');
    expect(out).toContain('Epidemiology & Biostatistics');
  });

  it('a raw variant expands to its canonical too', () => {
    const out = expandSubject('Biostatistics');
    expect(out).toContain('Biostatistics');
    expect(out).toContain('Biostatistics & Epidemiology');
  });

  it('a canonical system expands to the raw labels SYSTEM_NORMALIZE maps from', () => {
    const out = expandSystem('Respiratory');
    expect(out).toContain('Respiratory');
    expect(out).toContain('Respiratory, Gastrointestinal');
    expect(out).toContain('Respiratory System');
  });

  it('unmapped labels expand to themselves only', () => {
    expect(expandSubject('Behavioral Science')).toEqual(['Behavioral Science']);
  });

  it('comma-joined params expand token by token', () => {
    const out = expandLabelParam('Biostatistics,Cardiovascular System', 'subject');
    expect(out).toContain('Biostatistics & Epidemiology');
    expect(out).toContain('Cardiovascular System');
  });
});

describe('normalizeDiseaseName aliases', () => {
  it('merges the ADHD abbreviation with its expansion', () => {
    expect(normalizeDiseaseName('ADHD')).toBe('Attention Deficit Hyperactivity');
    expect(normalizeDiseaseName('Attention Deficit Hyperactivity Disorder')).toBe(
      'Attention Deficit Hyperactivity',
    );
  });

  it('merges spelled-out GERD with the reference abbreviation', () => {
    expect(normalizeDiseaseName('Gastroesophageal Reflux Disease')).toBe('GERD');
    expect(normalizeDiseaseName('GERD')).toBe('GERD');
  });

  it('does NOT merge clinically distinct bipolar types', () => {
    expect(normalizeDiseaseName('Bipolar I Disorder')).toBe('Bipolar I');
    expect(normalizeDiseaseName('Bipolar II Disorder')).toBe('Bipolar II');
    expect(normalizeDiseaseName('Bipolar I Disorder')).not.toBe(
      normalizeDiseaseName('Bipolar II Disorder'),
    );
  });
});
