// 이력 줄은 모두 지어낸 것이다.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALLOWED, LENGTH, copyCheck, letters } from './copy-check.mjs'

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
