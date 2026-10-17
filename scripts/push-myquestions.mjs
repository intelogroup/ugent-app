#!/usr/bin/env node
// Upserts myquestions/*-blockN-review.json into Supabase nbme_items.
// Usage: node scripts/push-myquestions.mjs [--dry-run]
import { readFileSync, readdirSync } from 'fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '').trim()]; }),
);
const dryRun = process.argv.includes('--dry-run');

// form26-* is a byte-for-byte copy of form26B mislabeled "Form 34"
const SKIP = /^form26-block/;
// Scraper reused a stale header on these files; content is unique
const FORM_FIX = { 'form32-block': 'Form 32', 'form30B-block1-': 'Form 30B' };

const rows = [];
for (const f of readdirSync('myquestions').filter((f) => /-block\d+-review\.json$/.test(f)).sort()) {
  if (SKIP.test(f)) continue;
  const d = JSON.parse(readFileSync(`myquestions/${f}`, 'utf8'));
  const fix = Object.entries(FORM_FIX).find(([p]) => f.startsWith(p));
  const form = fix ? fix[1] : d.form;
  for (const it of d.items) {
    // Parser only captured A-H letters; recover I/J from the "I . text" prefix
    const options = it.options.map((o) => (o.letter ? o : { letter: o.text.trim().charAt(0), ...o }));
    if (!options.some((o) => o.letter === it.correctAnswer)) throw new Error(`${f} Q${it.qnum}: correct answer not in options`);
    rows.push({
      item_id: it.itemId, item_key: it.itemKey, form, block: d.block, qnum: it.qnum,
      stem: it.stem, options, correct_answer: it.correctAnswer, your_answer: it.yourAnswer ?? null, rationale: it.rationale,
    });
  }
}

const ids = new Set(rows.map((r) => r.item_id));
if (ids.size !== rows.length) throw new Error(`duplicate item_id: ${rows.length - ids.size}`);
const byForm = {};
for (const r of rows) byForm[r.form] = (byForm[r.form] ?? 0) + 1;
console.log(`${rows.length} rows`, byForm);
if (dryRun) process.exit(0);

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
// 100/batch: rationales are long, 500-row payloads get the socket dropped
for (let i = 0; i < rows.length; i += 100) {
  const { error } = await sb.from('nbme_items').upsert(rows.slice(i, i + 100), { onConflict: 'item_id' });
  if (error) throw error;
}
const { count } = await sb.from('nbme_items').select('*', { count: 'exact', head: true });
console.log(`nbme_items now has ${count} rows`);
