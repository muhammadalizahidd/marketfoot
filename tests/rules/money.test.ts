import test from "node:test";
import assert from "node:assert/strict";
import { moneyPercent,moneySum,moneyRatio } from "../../src/rules/money";
test("money arithmetic preserves cents",()=>{assert.equal(moneySum(0.1,0.2),0.3);assert.equal(moneyRatio(1250,8,100),100);});
test("undefined sub-cent rounding fails explicitly",()=>{assert.throws(()=>moneyRatio(0.01,7,100),/arrondi/);});
test("the transfer tax rounds to the nearest cent, half away from zero",()=>{assert.deepEqual([moneyPercent(1250,8),moneyPercent(0.05,10),moneyPercent(0.04,10),moneyPercent(-0.05,10)],[100,0.01,0,-0.01]);});
