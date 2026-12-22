import { beforeEach, expect, it } from 'vitest'
import { initialHistoryView, useUi } from './store/ui'

beforeEach(()=>useUi.setState({historyView:initialHistoryView(),historyDay:null,historySessionId:null,tab:'home'}))

it('retains a complete History browsing scope while visiting another tab',()=>{
  const scope={mode:'week' as const,filters:true,session:7,anchor:'2026-10-14',query:'cell membrane',preset:'custom' as const,custom:{from:'2026-10-01',to:'2026-10-20'},itemId:12,categoryId:4,activityId:'reading',quality:'some' as const,groupBy:'subject' as const,selectedDay:'2026-10-15'}
  useUi.getState().setHistoryView(scope)
  useUi.getState().setTab('library')
  useUi.getState().setTab('history')
  expect(useUi.getState().historyView).toEqual(scope)
})

it('opens a requested session even when a previous search or calendar view would hide it',()=>{
  useUi.getState().setHistoryView({mode:'month',query:'unrelated',itemId:8,categoryId:3,activityId:'reading',quality:'clean',preset:'custom',selectedDay:'2026-09-01'})
  useUi.getState().openHistorySession(42)
  const state=useUi.getState()
  expect(state.tab).toBe('history')
  expect(state.historySessionId).toBe(42)
  expect(state.historyView).toMatchObject({mode:'log',session:42,query:'',itemId:null,categoryId:null,activityId:null,quality:null,preset:'all',selectedDay:null,groupBy:'day'})
})

it('a requested calendar day opens in the month with a clear scope',()=>{
  useUi.getState().setHistoryView({mode:'log',session:3,query:'hidden',itemId:9})
  useUi.getState().openHistoryDay('2026-10-27')
  const state=useUi.getState()
  expect(state.historyView).toMatchObject({mode:'month',anchor:'2026-10-27',session:null,preset:'all',selectedDay:'2026-10-27',query:'',itemId:null})
  expect(state.historyDay).toBe('2026-10-27')
  useUi.getState().clearHistoryDay()
  expect(useUi.getState().historyView.selectedDay).toBe('2026-10-27')
})
