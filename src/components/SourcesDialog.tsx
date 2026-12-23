import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { formatDay, GRADE_NAME } from '../format.ts'
import type { ProjectFile, SourceInfo } from '../model/types.ts'

export function SourcesDialog({ file, sources, onClose }: { file: ProjectFile | null; sources: SourceInfo[]; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  const near = file?.projects.filter((p) => p.location.method === 'lot-near').length
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} aria-labelledby="sources-title">
      <header className="dialog__head">
        <h2 id="sources-title">자료 안내</h2>
        <button type="button" className="icon-button" aria-label="닫기" onClick={() => ref.current?.close()}><X size={22} strokeWidth={1.75} aria-hidden /></button>
      </header>
      <div className="dialog__body">
        <h3>이 지도가 모르는 것</h3>
        <ul>
          <li>법으로 정한 정비구역 경계를 가지고 있지 않습니다. 지도의 윤곽은 단지 모양입니다(법정 경계 아님).</li>
          {file && <li>{file.counts.total}곳 가운데 {file.counts.byGrade.dong}곳은 동까지만 알고, {near}곳은 근처 지번으로 어림한 위치입니다. 점은 대표 지번 자리이고 구역의 중심이 아닙니다.</li>}
          <li>성남의 모든 정비사업이 들어 있다는 보장이 없습니다.</li>
          <li>날짜는 성남시 페이지에 적힌 값이고 고시문과 대조하지 않았습니다.</li>
          <li>공개 자료를 모아 보여 주는 참고용 지도입니다. 투자 판단 자료가 아닙니다.</li>
        </ul>
        <h3>자료를 가져온 곳</h3>
        <table className="source-table">
          <thead><tr><th scope="col">자료</th><th scope="col">기준일</th><th scope="col">받은 날</th><th scope="col">이용 조건</th><th scope="col">근거</th></tr></thead>
          <tbody>
            {sources.map((s) => (
              <tr key={s.id}>
                <th scope="row"><a href={s.url} target="_blank" rel="noreferrer">{s.title}<span className="sr-only">(새 창)</span></a><span className="source-table__by">{s.provider}</span></th>
                <td data-label="기준일">{s.asOf ? formatDay(s.asOf) : '기록 없음'}</td>
                <td data-label="받은 날">{formatDay(s.retrieved)}</td>
                <td data-label="이용 조건">{s.license}</td>
                <td data-label="근거">{GRADE_NAME[s.grade]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3>지도 자료</h3>
        <ul>
          <li>© OpenStreetMap 기여자(ODbL)</li>
          <li>Overture Maps Foundation</li>
          <li>East Asian Buildings(CC BY 4.0)</li>
          <li>지형: AWS Terrain Tiles</li>
          <li>건물 높이의 약 69%는 추정값입니다.</li>
        </ul>
        <h3>고칠 것을 알리는 곳</h3>
        <p>공개 저장소를 연 뒤에 알리는 주소를 적습니다.</p>
      </div>
    </dialog>
  )
}
