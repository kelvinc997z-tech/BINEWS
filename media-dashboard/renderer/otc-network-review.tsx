import React from 'react';
import {AbsoluteFill, Audio, Composition, Img, registerRoot, spring, staticFile, useCurrentFrame} from 'remotion';

const defaultScenes = [
  {end:7, title:'Same token. Which network?', rows:[['Token','USDC'],['Before you send','Check the network']], detail:'USDC settlement'},
  {end:15, title:'Confirm which USDC', rows:[['Network','Ask the OTC desk'],['Token version','Native or bridged']], detail:'Use the supported token'},
  {end:25, title:'Match the network', rows:[['Deposit instructions','Network from the desk'],['Wallet selection','Same network']], detail:'An address alone may be ambiguous'},
  {end:32, title:'Test before the full transfer', rows:[['If supported','Send a small test'],['Then','Wait for credit']], detail:'Confirm with your OTC desk'},
  {end:41, title:'Check before sending', rows:[['Network and token','Match both'],['Address and memo','Check desk instructions']], detail:'Pause if any detail differs'},
  {end:45, title:'Black IntelliSense.', rows:[], detail:'blackintellisense.com'},
];

function Reel({subtitles=[],scenes=defaultScenes}:{subtitles?:string[];scenes?:typeof defaultScenes}) {
  const frame=useCurrentFrame();
  const index=scenes.findIndex(scene=>frame<scene.end*30);
  const scene=scenes[index];
  const local=frame-(scenes[index-1]?.end??0)*30;
  const enter=spring({frame:local,fps:30,config:{damping:22,stiffness:115}});
  const closing=index===scenes.length-1;
  return <AbsoluteFill style={{background:closing?'#121326':'#f2f2f7',color:closing?'#fff':'#1f2030',fontFamily:'Arial, sans-serif'}}>
    <Audio src={staticFile('otc-quote/mix.wav')}/>
    <div style={{position:'absolute',left:86,right:105,top:138,display:'flex',justifyContent:'space-between',alignItems:'center'}}>
      <Img src={staticFile('brand60/brand.png')} style={{width:285,maxHeight:105,objectFit:'contain',objectPosition:'left center'}} />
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
