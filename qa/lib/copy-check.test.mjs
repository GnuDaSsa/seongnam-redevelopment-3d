// 이력 줄은 모두 지어낸 것이다.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALLOWED, LENGTH, NAME_LIMIT, compareCounts, copyCheck, grown, letters, longNames, pieces } from './copy-check.mjs'

const LINE = '2031. 4. 7. 가나다라 마바사아 자차카타 파하거너 더러머버 서어저처 (제12호)'
const bare = letters(LINE)
const check = copyCheck([{ id: 'x-1', text: LINE }], [], [])

test('가운데 13자를 품으면 걸리고 12자는 걸리지 않는다', () => {
  assert.equal(check.find(`앞말 ${bare.slice(4, 4 + LENGTH)} 뒷말`).length, 1)
  assert.equal(check.find(`앞말 ${bare.slice(4, 4 + LENGTH - 1)} 뒷말`).length, 0)
})

test('날짜·번호·띄어쓰기만 바꾼 복사는 걸린다', () => {
  const [hit] = check.find(LINE.replace('2031. 4. 7.', '2044년 12월 1일').replace('12호', '9호').replaceAll(' ', ''))
  assert.equal(hit.id, 'x-1')
  assert.equal(hit.lineLength, bare.length)
  assert.ok(hit.length >= LENGTH)
})

test('이름 하나 안에만 있는 13자는 세지 않고, 이름 밖으로 이어지면 센다', () => {
  const name = bare.slice(0, 16)
  const named = copyCheck([{ id: 'x-1', text: LINE }], [name], [])
  assert.equal(named.find(`제도 ${name}`).length, 0)
  assert.equal(named.find(bare.slice(0, 17)).length, 1)
})

test('고정 허용 목록은 15개 이하이고 까닭이 있고 문장이 아니다', () => {
  assert.ok(ALLOWED.length <= 15, `${ALLOWED.length}개`)
  for (const [term, reason] of ALLOWED) {
    assert.ok(reason?.length > 5, '까닭')
    assert.ok(!/(습니다|니다|했다|하였다|됨|함)$|[.!?]/.test(term), '서술어가 있는 글')
    assert.ok(letters(term).length >= LENGTH, '13자보다 짧은 항목은 쓸모가 없다')
  }
})

test('이름 칸이 30자를 넘으면 알리고, 그 글은 빼 주지 않는다', () => {
  const long = '긴'.repeat(5) + bare.slice(0, 26)
  assert.equal(long.length, NAME_LIMIT + 1)
  assert.deepEqual(longNames([{ where: 'a', text: long }, { where: 'b', text: `${long.slice(1)} 12. 3` }]), [{ where: 'a', length: 31 }])
  assert.equal(copyCheck([{ id: 'x-1', text: LINE }], [long], []).find(long).length, 1)
  assert.equal(copyCheck([{ id: 'x-1', text: LINE }], [long.slice(1)], []).find(long.slice(1)).length, 0)
})

test('파일별 조각 수: 늘면 over, 줄면 under, 새 파일의 기준은 0', () => {
  assert.equal(pieces(check, bare.slice(0, LENGTH)), 1)
  assert.equal(pieces(check, bare.slice(0, LENGTH + 2)), 3)
  const { over, under } = compareCounts({ a: 3, b: 1, c: 2, d: 1 }, { a: 3, b: 2, c: 1, e: 4 })
  assert.deepEqual(over.map((f) => f.file), ['c', 'd'])
  assert.deepEqual(under.map((f) => f.file), ['b', 'e'])
})

test('커밋에서 늘어난 것만 잡는다(줄었거나 그대로, 지운 파일은 아니다)', () => {
  const zero = '0'.repeat(4)
  const log = [
    '\x01c1', `:100644 100644 one three M\tdocs/a.md`, `:000000 100644 ${zero} one A\tdocs/new.md`,
    '\x01c2', ':100644 100644 three one M\tdocs/a.md', ':100644 100644 one one R100\tdocs/a.md\tdocs/b.md',
    `:100644 000000 three ${zero} D\tdocs/b.md`, `:000000 100644 ${zero} three A\tpublic/data/x.json`,
  ].join('\n')
  const count = { one: 1, three: 3 }
  assert.deepEqual(grown(log, (blob) => count[blob], (path) => path.startsWith('public/')), [
    { commit: 'c1', path: 'docs/a.md', was: 1, now: 3 },
    { commit: 'c1', path: 'docs/new.md', was: 0, now: 1 },
  ])
})
