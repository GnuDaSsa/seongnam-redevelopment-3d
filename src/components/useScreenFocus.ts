import { useEffect, type RefObject } from 'react'

/** 화면이 바뀌면 맨 위부터 보이고, 방금 누른 단추가 사라져 갈 곳을 잃은 초점은 새 화면의 제목으로 옮긴다. */
export function useScreenFocus(root: RefObject<HTMLElement | null>, id?: string) {
  useEffect(() => {
    root.current?.closest('.panel__body')?.scrollTo(0, 0)
    if (document.activeElement === document.body || !document.activeElement) root.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [root, id])
}
