import { formatDay, SOURCE_NAME } from '../format.ts'
import { MISSING_LABEL } from '../model/labels.ts'
import type { Maybe } from '../model/types.ts'

interface Props<T> {
  name: string
  data: Maybe<T>
  format(value: T): string
  /** 값 아래 덧붙이는 사실(분양·임대 등) */
  extra?: string
}

/** 이름 · 값 · 출처 · 기준일. 원천끼리 다르면 둘 다 보여 준다. */
export function ValueRow<T>({ name, data, format, extra }: Props<T>) {
  if (data.state === 'missing') {
    if (data.reason === 'not-applicable') return null
    return (
      <div className="value">
        <dt>{name}</dt>
        <dd className="value__missing">{MISSING_LABEL[data.reason]}</dd>
      </div>
    )
  }
  const shown = format(data.value)
  // 소수점 아래만 다른 값(면적)은 같은 값으로 본다.
  const others = (data.alternates ?? []).filter((a) =>
    typeof a.value === 'number' && typeof data.value === 'number' ? Math.abs(a.value - data.value) >= 1 : format(a.value) !== shown)
  return (
    <div className="value">
      <dt>{name}</dt>
      <dd className="value__main">{shown}</dd>
      {extra && <dd className="value__extra">{extra}</dd>}
      <dd className="value__source">{SOURCE_NAME[data.source]} · {formatDay(data.asOf)} 기준</dd>
      {others.length > 0 && (
        <dd className="value__differ">
          자료마다 다름: {others.map((a) => `${SOURCE_NAME[a.source]} ${format(a.value)}(${formatDay(a.asOf.slice(0, 7))})`).join(' · ')} · {SOURCE_NAME[data.source]} {shown}
        </dd>
      )}
    </div>
  )
}
