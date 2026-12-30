"use client";
import {useState} from "react";
import {trackEvent} from "@/lib/analytics";

export function ResearchCopy({text,label,event,show=false}:{text:string;label:string;event:string;show?:boolean}){
  const [state,set]=useState("");
  return <div className="research-copy">
    {(show||state==="Select and copy the text below.")&&<textarea readOnly aria-label={label} rows={4} value={text} onFocus={e=>e.target.select()}/>}
    <button type="button" onClick={async()=>{
      try{await navigator.clipboard.writeText(text);set("Copied");trackEvent(event);}
      catch{set("Select and copy the text below.");}
    }}>{label}</button><span role="status">{state}</span>
  </div>;
}
