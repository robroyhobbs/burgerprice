import {test} from "node:test";
import assert from "node:assert/strict";
import { completeRelease } from "./release-check.ts";
import { CITY_ROSTER } from "./city-roster.ts";
const rows=CITY_ROSTER.map(({slug})=>({slug,bpi:14}));
const week="2026-12-28";
test("only complete, unique and valid city sets finalize",()=>{
  assert.ok(completeRelease(week, rows));
  assert.ok(!completeRelease(week, rows.filter(r=>r.slug!=="denver-co")));
  assert.ok(!completeRelease(week,[rows[1],...rows.slice(1)]));
  assert.ok(!completeRelease(week,[{...rows[0],bpi:NaN},...rows.slice(1)]));
});
