import type { FrozenQuestion } from './followupEvidence'

export interface DiscoverySnapshot {
  question?:FrozenQuestion
  id:string; title:string; from:string; to:string; n:number; nOther:number;
  days:number; daysOther:number; unit:string; delta:number; replicated:boolean; strong:boolean
}
export interface DiscoveryRecord {
  key:string; scope:string; scopeLabel:string; status:'saved'|'dismissed'|'seen'; checkedOn:string; snapshot:DiscoverySnapshot
}
