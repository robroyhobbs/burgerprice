import { ImageResponse } from "next/og";
import type { weeklyPack } from "@/lib/weekly-pack";
import { money } from "@/lib/chain-prices";

export function graphic(pack:NonNullable<ReturnType<typeof weeklyPack>>,headers:Headers){
  const price = (n:number)=>(n<0?"−":n>0?"+":"")+money(Math.abs(n)/100);
  const max=Math.max(1,...pack.rows.map(r=>Math.abs(r.gap)));
  return new ImageResponse(
    <div style={{display:"flex",flexDirection:"column",width:"100%",height:"100%",background:"#faf9f3",padding:"38px 56px",fontSize:26,color:"#152024"}}>
      <div style={{display:"flex",justifyContent:"space-between",borderBottom:"5px solid #152024",paddingBottom:16,fontWeight:700}}>
        <span>BURGER PRICE INDEX</span><span>{pack.date}</span>
      </div>
      <div style={{display:"flex",fontSize:61,fontWeight:700,marginTop:20}}>Big Mac vs. ShackBurger</div>
      <div style={{display:"flex",alignItems:"center",marginBottom:18}}>
        <span style={{fontSize:78,color:"#ad3613",fontWeight:700}}>{price(pack.cents)}</span>
        <span style={{marginLeft:36,fontSize:25,width:600}}>Average estimated difference across {pack.rows.length} cities. ShackBurger minus Big Mac.</span>
      </div>
      <div style={{display:"flex",background:"#20494c",color:"white",padding:"9px 12px",fontSize:22}}>
        <span style={{width:310}}>CITY</span><span style={{width:180}}>BIG MAC</span><span style={{width:230}}>SHACKBURGER</span><span>DIFFERENCE</span>
      </div>
      {pack.rows.map(r=><div key={r.slug} style={{display:"flex",alignItems:"center",height:42,padding:"0 12px",borderBottom:"1px solid #bac3bc"}}>
        <span style={{width:310}}>{r.name}</span><span style={{width:180}}>{money(r.mac)}</span><span style={{width:230}}>{money(r.shack)}</span>
        <span style={{width:115,fontWeight:700}}>{price(r.gap)}</span>
        <div style={{height:12,width:103*Math.abs(r.gap)/max,background:r.gap<0?"#20494c":"#ad3613"}} />
      </div>)}
      <div style={{display:"flex",fontSize:21,marginTop:22}}>{pack.note}</div>
      <div style={{display:"flex",marginTop:16,borderTop:"3px solid #152024",paddingTop:10,fontWeight:700}}>burgerprice.com/prices</div>
    </div>,{width:1080,height:1350,headers});
}
