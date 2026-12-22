import { create } from 'zustand'
import type { CheckId } from '@core/diagnosis'
import type { LabId, LearnAction, LearnState, LessonId } from '@core/learn'
type LearnView='you'|'lab'|'guide'|'strategies'|'saved'
interface LearnStore {data:LearnState|null;error:string;busy:boolean;view:LearnView;lesson:LessonId|null;revisiting:boolean;query:string;topic:string;collection:string;scroll:number;check:CheckId|null;lab:LabId;openLab:(id:LabId)=>void;load:()=>Promise<void>;act:(a:LearnAction)=>Promise<boolean>;navigate:(view:LearnView)=>void;open:(id:LessonId,revisiting?:boolean)=>void;close:()=>void}
let queue=Promise.resolve()
export const useLearn=create<LearnStore>((set,get)=>({
 data:null,error:'',busy:false,view:'you',check:null,lab:'switch',lesson:null,revisiting:false,query:'',topic:'',collection:'',scroll:0,
 load:async()=>{try{const data=await window.api.invoke('learn:get');set({data,error:''})}catch{set({error:'Could not load Learn progress. Your study records are unaffected. Retry to continue.'})}},
 act:async action=>{
   let ok=false
   const task=async():Promise<void>=>{set({busy:true,error:''});try{const data=await window.api.invoke('learn:act',action);set({data});ok=true}catch{set({error:'Could not save Learn progress. Keep this page open and retry.'})}finally{set({busy:false})}}
   queue=queue.then(task,task);await queue;return ok
 },
 navigate:view=>{set({view,lesson:null,revisiting:false,scroll:0})},
 openLab:lab=>set({view:'lab',lesson:null,lab}),
 open:(lesson,revisiting=false)=>{set({lesson,revisiting,scroll:0});void get().act({type:'view',id:lesson})},
 close:()=>set({lesson:null,revisiting:false})
}))
