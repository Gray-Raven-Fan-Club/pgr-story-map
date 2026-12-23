// node scripts/test-check-pr.mjs   check-pr.mjs 自己的测试
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { title, commit, pull } from './check-pr.mjs';
const no = (r, w) => assert.ok(r.some(x => x.includes(w)), `应该提示“${w}”，实际是 ${JSON.stringify(r)}`);
assert.deepEqual(title('九龙的位置挪到珠江口'), []); no(title('Update earth.json'), '中文'); no(title('fix: 修了九龙的位置'), '前缀'); no(title('更新 earth.json'), '笼统'); no(title('九龙挪了。'), '句号'); no(title('字'.repeat(61)), '60'); no(title(''), '空');
assert.deepEqual(commit('九龙的位置挪到珠江口\n\n正文写了在珠江口。\n\n验证：npm run check 通过。\n'), []); assert.deepEqual(commit('Merge branch main'), []); no(commit('九龙的位置挪到珠江口\n'), '验证'); no(commit('九龙的位置挪到珠江口\n验证：通过'), '空一行');
const body = (a, b) => `## 改了什么、为什么\n<!-- 提示 -->\n${a}\n\n## 验证\n<!-- 提示 -->\n${b}\n\n## 对照一遍\n- [ ] x\n`;
assert.deepEqual(pull('九龙的位置挪到珠江口', body('正文写了', '跑了 check').replaceAll('\n', '\r\n')), []); no(pull('九龙的位置挪到珠江口', body('', '跑了')), '改了什么'); no(pull('九龙的位置挪到珠江口', body('正文写了', '')), '验证'); no(pull('九龙的位置挪到珠江口', ''), '验证');
const blank = pull('九龙的位置挪到珠江口', fs.readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8')); assert.equal(blank.length, 2, '没填的模板应该提示两处');
console.log('check-pr 的测试通过');
