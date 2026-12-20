import React from 'react';
import {AbsoluteFill, Audio, Composition, Img, registerRoot, spring, staticFile, useCurrentFrame} from 'remotion';

const scenes = [
  {end:7, title:'The chart price is a reference', rows:[['Reference price','US$1.000'],['Desk quote','US$1.002']], detail:'Illustrative example'},
  {end:15, title:'What the desk quote covers', rows:[['Amount','1,000 USDC'],['Quote validity','Check the expiry']], detail:'Confirm before accepting'},
  {end:25, title:'Calculate the trade value', rows:[['1,000 USDC × US$1.002','US$1,002']], detail:'Before fees · illustrative'},
  {end:32, title:'Compare what you actually pay', rows:[['Trade value','US$1,002'],['Fee','US$3'],['Total to pay','US$1,005']], detail:'All-in total · illustrative'},
  {end:41, title:'Read the settlement terms', rows:[['Before paying','Token, network and address'],['Before confirming','Expiry and delivery time']], detail:'Check each detail with the desk'},
  {end:45, title:'Black IntelliSense.', rows:[], detail:'blackintellisense.com'},
];

function Reel({subtitles=[]}:{subtitles?:string[]}) {
  const frame=useCurrentFrame();
  const index=scenes.findIndex(scene=>frame<scene.end*30);
  const scene=scenes[index];
  const local=frame-(scenes[index-1]?.end??0)*30;
  const enter=spring({frame:local,fps:30,config:{damping:22,stiffness:115}});
  const closing=index===scenes.length-1;
  return <AbsoluteFill style={{background:closing?'#121326':'#f2f2f7',color:closing?'#fff':'#1f2030',fontFamily:'Arial, sans-serif'}}>
    <Audio src={staticFile('otc-quote/mix.wav')}/>
    <div style={{position:'absolute',left:86,right:105,top:138,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
      <div style={{borderRadius:14,background:'#252044',color:'white',padding:'10px 16px',fontSize:38,fontWeight:800}}>B.</div>
      <div style={{fontSize:29,fontWeight:700}}>Black IntelliSense</div>
    </div>
    <div style={{position:'absolute',top:closing?700:385,left:88,right:108,transform:'translateY('+((1-enter)*34)+'px)',opacity:enter}}>
      {!closing&&<Img src={staticFile('otc45/usdc.png')} style={{width:106,height:106,borderRadius:60,boxShadow:'0 15px 35px #3d70c643',marginBottom:28}} />}
      <h1 style={{fontSize:closing?94:82,letterSpacing:'-.055em',lineHeight:1.02,margin:'0 0 26px'}}>{scene.title}</h1>
      <p style={{fontSize:35,color:closing?'#dad8f1':'#565772',margin:'0 0 38px'}}>{scene.detail}</p>
      {scene.rows.length>0&&<div style={{background:'#fff',border:'2px solid #e2e1ef',borderRadius:34,boxShadow:'0 16px 40px #251d5615',padding:'5px 28px'}}>
        {scene.rows.map(([label,value],i)=><div key={label} style={{display:'flex',gap:20,justifyContent:'space-between',alignItems:'center',minHeight:111,borderTop:i?'2px solid #eeeef5':'none',color:label==='Total to pay'?'#6041cf':'#1f2030'}}>
          <span style={{fontSize:33}}>{label}</span><strong style={{fontSize:value.length>19?33:46,textAlign:'right',fontVariantNumeric:'tabular-nums'}}>{value}</strong>
        </div>)}
      </div>}
    </div>
    {!closing&&subtitles[index]&&<div style={{position:'absolute',left:88,right:108,bottom:235,borderRadius:22,padding:'22px 26px',background:'#262247',color:'#fff',fontSize:35,lineHeight:1.27}}>{subtitles[index]}</div>}
  </AbsoluteFill>;
}

registerRoot(()=><Composition id="OtcQuote" component={Reel} width={1080} height={1920} fps={30} durationInFrames={1350} defaultProps={{subtitles:[]}}/>);
