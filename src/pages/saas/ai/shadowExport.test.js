import test from "node:test";
import assert from "node:assert/strict";
import { statementCsv } from "./shadowExport.js";

test("pricing export distinguishes missing attempts from measured zero", () => {
  const csv = statementCsv({organizationId:"245",locationId:"241"}, {
    month:"2026-12", planKey:"starter", revision:4, reconciliation:"pending",
    breakdown:[{locationId:"241",usage:{ledger:{},incomplete_attempts:[{request_id:"gap-id",slot:"primary",total:null}]},
      pricing:{revision:2,rows:[{provider:"local",model:"fixture",estimate:"0.000000",rate:{currency:"USD",input:"0",output:"0"}}]}}],
    credits:[],
  });
  assert.match(csv, /"usage_gap".*"gap-id"/);
  assert.match(csv, /"model".*"USD","0","0","0.000000"/);
});

test("shadow CSV separates scope, unknowns, signed adjustments and untrusted cell text", () => {
  const csv = statementCsv({organizationId:"245",locationId:"241"}, {
    month:"2026-12", planKey:"starter", revision:3, reconciliation:"pending", over:null,
    breakdown:[{locationId:"241",usage:{reconciliation:"pending", ledger:{tokens:10,attempts:2},rows:[
      {model:'+unsafe,"label"',provider:"local", total_tokens:null,unknown:1},
    ]}}], credits:[{amount:-10, reason:" =untrusted"}],
  });
  assert.match(csv, /"organization","shadow","2026-12","245","241"/);
  assert.match(csv, /"'\+unsafe,""label"""/);
  assert.match(csv, /"-10","' =untrusted"/);
  assert.equal(csv.split("\r\n").length, 6);
});
