/**
 * The "GradeOS Import" bookmark.
 *
 * Runs in the student's own signed-in Infinite Campus tab. It reads the same
 * grade data the Campus Student portal shows (same-origin requests, so no
 * password or cookie ever leaves that tab), opens GradeOS, and hands the data
 * over with postMessage after a handshake. If the hand-off is blocked, it
 * downloads the data as a file to import on the JSON tab instead.
 *
 * Parsing happens in GradeOS, not here; this script only fetches and sends.
 */
import { IC_BUNDLE_TYPE, MAX_SECTIONS } from "./ic-payload";

export const RECEIVE_PATH = "/import/receive";
export const READY_MESSAGE = "gradeos-ready";

export function bookmarkletSource(gradeosOrigin: string): string {
  const G = JSON.stringify(gradeosOrigin);
  return `(async()=>{
const G=${G};
if(!/(^|\\.)infinitecampus\\.org$/i.test(location.hostname)){alert("GradeOS Import: open your Infinite Campus grades first (sign in through ClassLink), then click this bookmark again.");return}
const w=window.open(G+${JSON.stringify(RECEIVE_PATH)},"gradeos-import");
const j=async p=>{try{const r=await fetch(p,{credentials:"same-origin",headers:{Accept:"application/json"}});return r.ok&&(r.headers.get("content-type")||"").indexOf("json")>=0?await r.json():null}catch(e){return null}};
const list=await j("/campus/resources/portal/grades");
if(!list){alert("GradeOS Import could not read your grades from this tab. Make sure you are signed in to Infinite Campus, then try again. You can also save the Grades page and import it on the HTML tab.");if(w)w.close();return}
const ids=new Set();const walk=(n,d)=>{if(!n||typeof n!=="object"||d>12)return;if(Array.isArray(n)){n.forEach(x=>walk(x,d+1));return}if(n.sectionID!=null&&(n.courseName!=null||n.courseID!=null))ids.add(String(n.sectionID));Object.values(n).forEach(v=>walk(v,d+1))};walk(list,0);
const details={};for(const id of Array.from(ids).slice(0,${MAX_SECTIONS})){const b=await j("/campus/resources/portal/grades/detail/"+encodeURIComponent(id));if(b)details[id]=b}
const data={type:${JSON.stringify(IC_BUNDLE_TYPE)},list:list,details:details,exportedAt:new Date().toISOString()};
let sent=false;
const save=()=>{if(sent)return;sent=true;const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));a.download="gradeos-infinite-campus.json";document.body.appendChild(a);a.click();a.remove();alert("GradeOS Import saved your grades as gradeos-infinite-campus.json. In GradeOS, open Import, then the JSON tab, and choose that file.")};
if(!w){save();return}
window.addEventListener("message",e=>{if(!sent&&e.origin===G&&e.source===w&&e.data&&e.data.type===${JSON.stringify(READY_MESSAGE)}){sent=true;w.postMessage(data,G)}});
setTimeout(save,20000);
})();`;
}

export function bookmarkletHref(gradeosOrigin: string): string {
  return "javascript:" + encodeURIComponent(bookmarkletSource(gradeosOrigin).replace(/\n/g, ""));
}
