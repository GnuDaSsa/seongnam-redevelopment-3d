import type { FeatureCollection } from 'geojson'
import type { DongBadge } from '../map/api.ts'
import type { Policy, PolicyLink, ProjectFile, ProjectType, SourceInfo, StepId } from '../model/types.ts'

export interface Texts {
  types: Record<ProjectType, { name: string; intro: string }>
  steps: Record<StepId, { name: string; plain: string }>
}

export interface AppData {
  file: ProjectFile
  shapes: FeatureCollection
  dongs: DongBadge[]
  policies: Policy[]
  links: PolicyLink[]
  sources: SourceInfo[]
  texts: Texts
}

async function read<T>(name: string): Promise<T> {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${name}`)
  if (!response.ok) throw new Error(`${name} ${response.status}`)
  return response.json() as Promise<T>
}

export async function loadData(): Promise<AppData> {
  const [file, shapes, dongs, policies, sources, texts] = await Promise.all([
    read<ProjectFile>('projects.json'),
    read<FeatureCollection>('project-shapes.geojson'),
    read<DongBadge[]>('dongs.json'),
    read<{ policies: Policy[]; links: PolicyLink[] }>('policies.json'),
    read<SourceInfo[]>('sources.json'),
    read<Texts>('texts.json'),
  ])
  return { file, shapes, dongs, policies: policies.policies, links: policies.links, sources, texts }
}
