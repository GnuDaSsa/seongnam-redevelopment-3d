import { ExternalLink } from 'lucide-react'
import { formatDay, koreanDates } from '../format.ts'
import { TYPE_LABEL } from '../model/labels.ts'
import type { Policy } from '../model/types.ts'

const KIND = { law: '법', ordinance: '조례', plan: '계획', program: '사업 방식' }
const DATE_NAME = { law: '시행일', ordinance: '시행일', plan: '고시일', program: '시작한 날' }

export function PolicyCard({ policy, related, onShow }: { policy: Policy; related: number; onShow(id: string): void }) {
  return (
    <article className="policy" id={`policy-${policy.id}`} tabIndex={-1} aria-labelledby={`policy-${policy.id}-name`}>
      <p className="policy__kind">{KIND[policy.kind]}</p>
      <h4 id={`policy-${policy.id}-name`}>{policy.name}</h4>
      <p>{policy.summary}</p>
      {policy.effective.state === 'known' && <p className="sub">{DATE_NAME[policy.kind]} {formatDay(policy.effective.value)}</p>}
      {policy.facts.length > 0 && (
        <details className="fold">
          <summary>핵심 내용 {policy.facts.length}가지</summary>
          <dl className="facts">
            {policy.facts.map((f) => (
              <div key={f.label}>
                <dt>{f.label}{f.article && ` (${f.article})`}</dt>
                <dd>{koreanDates(f.value)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      {policy.table && (
        <div className="policy__table">
          <h5 id={`table-${policy.id}`}>노후·불량 건축물 기간</h5>
          <p className="warn">{policy.table.warning}</p>
          <table className="age-table" aria-labelledby={`table-${policy.id}`}>
            <caption>{policy.table.caption}</caption>
            <thead><tr>{policy.table.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>
              {policy.table.rows.map((row) => (
                <tr key={row[0]}>{row.map((cell, i) => (i === 0 ? <th key={i} scope="row">{koreanDates(cell)}</th> : <td key={i}>{cell}</td>))}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {policy.kind === 'law' && <p className="sub">이 법의 절차를 따르는 유형: {policy.appliesTo.map((t) => TYPE_LABEL[t]).join(', ')}</p>}
      {related > 0 && <button type="button" className="button button--primary" onClick={() => onShow(policy.id)}>관련 사업 {related}곳 지도에서 보기</button>}
      <p className="policy__foot">
        <a href={policy.url} target="_blank" rel="noreferrer">{policy.kind === 'law' || policy.kind === 'ordinance' ? '법령 원문' : '원문 보기'}<ExternalLink size={16} strokeWidth={1.75} aria-hidden /><span className="sr-only">(새 창)</span></a>
        <span className="sub">{formatDay(policy.checkedOn)} 확인</span>
      </p>
    </article>
  )
}
