import React from 'react';
import {ThreeCanvas} from '@remotion/three';
import {AbsoluteFill,Audio,Composition,Easing,Img,interpolate,registerRoot,Sequence,staticFile,useCurrentFrame} from 'remotion';

const shots = [
  {seconds:7, key:'OTC TRADING SOFTWARE', title:['Meet Black','IntelliSense.'], text:'Software for OTC desks, from live pricing to settlement workflows.', mark:null},
  {seconds:8, key:'01 / THE TERMINAL', title:['Price and trade.'], text:'Live bid and ask prices, negotiation, and trade tickets in one terminal.', mark:'intellitrade'},
  {seconds:9, key:'02 / THE TICKET', title:['From quote','to order.'], text:'Enter the amount, review the total, then confirm the trade.', mark:'intellitrade'},
  {seconds:8, key:'03 / ENTERPRISE', title:['Multiple desks.','One deployment.'], text:'Self-hosted IntelliTrade Enterprise supports multiple desks and desk-level permissions.', mark:null},
  {seconds:9, key:'04 / THE LIQUIDITY BRIDGE', title:[], text:'Combine connected liquidity feeds to build a reference price.', mark:'sense50'},
  {seconds:8, key:'05 / ROUTING', title:['Compare.','Route. Settle.'], text:'Sense50 routes the order to the best available quote from connected providers.', mark:'sense50'},
  {seconds:7, key:'06 / DESK CONTROL', title:['Your providers.','Your pricing.'], text:'Your desk controls markups. Your provider relationships stay with you.', mark:null},
  {seconds:4, key:'', title:['Black','IntelliSense.'], text:'Visit blackintellisense.com', mark:null},
] as const;
const accent='#38d9f5';

function Shape({at,size=[1,.2,1],color='#d6dae1',tilt=0}:{at:[number,number,number];size?:[number,number,number];color?:string;tilt?:number}) {
  return <mesh position={at} rotation={[0,tilt,0]}><boxGeometry args={size}/><meshStandardMaterial color={color} metalness={.29} roughness={.36}/></mesh>;
}
function Hub({at,glow=false}:{at:[number,number,number];glow?:boolean}) {
  return <mesh position={at}><cylinderGeometry args={[.54,.65,.35,48]}/><meshStandardMaterial color={glow?accent:'#cdd3dd'} metalness={.3} roughness={.31}/></mesh>;
}
function Stage({index,frame,frames}:{index:number;frame:number;frames:number}) {
  const p=interpolate(frame,[12,frames-22],[0,1],{easing:Easing.inOut(Easing.cubic),extrapolateLeft:'clamp',extrapolateRight:'clamp'});
  const roll=.10*Math.sin(frame/53);
  return <ThreeCanvas width={896} height={630} dpr={.66} camera={{position:[0,3.15,8.5],fov:40}}
    gl={{alpha:true,antialias:true}} onCreated={({camera})=>camera.lookAt(0,0,0)}>
    <ambientLight intensity={1.2}/><directionalLight position={[3,6,4]} intensity={3.5}/><directionalLight position={[-3,2,-4]} intensity={1.6}/>
    <group rotation={[0,-.24+roll,0]}>
      <Shape at={[0,-.65,0]} size={[5.75,.25,2.65]} color="#2d343e"/>
      {index===0&&<>
        <Shape at={[-1.32,-.12,0]} size={[1.7,.38,1.65]}/>
        <Hub at={[1.33,-.1,0]} glow/>
        <Shape at={[-1.3+2.62*p,.29,.13]} size={[.6,.09,.65]} color={accent} tilt={p*Math.PI}/>
      </>}
      {index===1&&<>
        <Shape at={[0,.31,-.5]} size={[3.45,1.62,.15]} color="#171e27"/>
        {[0,1,2,3,4].map(i=><Shape key={i} at={[-1.17+i*.54,.11,.0]} size={[.27,.34+.55*Math.abs(Math.sin(i+frame/43)),.33]} color={i<3?'#b9c6d5':accent}/>)}
        <Shape at={[0,-.26,.7]} size={[2.25,.12,.36]}/>
      </>}
      {index===2&&<>
        {[-1.65,0,1.65].map((x,i)=><Shape key={x} at={[x,-.39,0]} size={[1.21,.17,1.39]} color={p*2>=i?accent:'#9098a5'}/>)}
        <Shape at={[-1.65+3.3*p,.1+.41*Math.sin(Math.PI*p),0]} size={[.95,.16,1.05]} tilt={p*Math.PI}/>
      </>}
      {index===3&&<>
        {[-1.68,0,1.68].map((x,i)=><group key={x}><Shape at={[x,-.17,0]} size={[1.15,.58,1.18]} color={i===1?accent:'#d6dae1'}/><Shape at={[x,.31,0]} size={[.78,.15,.77]} color="#f4f5f6"/></group>)}
        <Shape at={[0,-.39,.78]} size={[4.6,.08,.35]} color={accent}/>
      </>}
      {(index===4||index===5)&&<>
        {[-.82,0,.82].map((z,i)=><group key={z}>
          <Shape at={[-1.92,-.20,z]} size={[.63,.24,.44]}/>
          <Shape at={[-1.1,-.43,z]} size={[1.16,.07,.12]} color={i===1||index===4?accent:'#666e7b'}/>
          {(index===4||i===1)&&<Shape at={[-1.81+(index===4?1.7:3.65)*p,.02,z*(1-p)]} size={[.24,.23,.24]} color={accent}/>}
        </group>)}
        <Hub at={[0,-.12,0]} glow/>
        <Shape at={[1.77,-.27,0]} size={[.9,.34,1.04]}/>
      </>}
      {index===6&&<>
        {[-1.45,0,1.45].map((x,i)=><group key={x}><Shape at={[x,-.1,0]} size={[.79,.33-.052*i,.97]} color={i===1?accent:'#dce0e7'}/>
          <Shape at={[x,.2+.25*Math.sin((p+i/4)*Math.PI),0]} size={[.49,.12,.5]} color="#f2f4f8"/></group>)}
      </>}
    </group>
  </ThreeCanvas>;
}

function Scene({index}:{index:number}) {
  const frame=useCurrentFrame();
  const shot=shots[index];
  const end=index===7;
  const branded=shot.mark!==null;
  const opacity=interpolate(frame,[0,10],[.1,1],{extrapolateRight:'clamp'});
  return <AbsoluteFill style={{background:end?'#08090b':branded?'#17212b':'#f4f4f2',color:end||branded?'#f4f4f2':'#0b0d12',padding:end?'0 96px':'196px 92px',fontFamily:'Arial,sans-serif',justifyContent:end?'center':undefined}}>
    {!end&&<div style={{display:'flex',alignItems:'center',justifyContent:'space-between',paddingBottom:22,borderBottom:branded?'2px solid #73818d':'2px solid #272c34'}}>
      <Img src={staticFile('brand60/brand.png')} style={{width:76,height:76,objectFit:'contain'}}/>
      <span style={{fontSize:23,fontWeight:800,letterSpacing:'.085em'}}>{shot.key}</span>
    </div>}
    <div style={{marginTop:end?0:47,fontSize:end?112:93,lineHeight:.96,fontWeight:900,letterSpacing:'-.065em',opacity}}>
      {shot.title.map(line=><div key={line}>{line}</div>)}
      {(index===1 || index===4) && shot.mark && <div style={{display:'table',marginTop:index===4?4:24}}>
        <Img src={staticFile('brand60/'+shot.mark+'.webp')} style={{height:index===4?100:71,width:'auto',display:'block'}}/>
      </div>}
    </div>
    {!end&&<div style={{position:'absolute',left:92,top:625,width:896,height:630,background:'radial-gradient(ellipse at 48% 37%,#32404e,#111620 74%)'}}>
      <Stage index={index} frame={frame} frames={shot.seconds*30}/>
      {shot.mark&&index!==1&&index!==4&&<div style={{position:'absolute',left:32,bottom:29}}>
        <Img src={staticFile('brand60/'+shot.mark+'.webp')} style={{height:46,width:'auto',display:'block'}}/>
      </div>}
    </div>}
    {end&&<div style={{fontSize:26,color:'#c9cdd5',marginTop:36}}>© 2026 Black IntelliSense. All rights reserved.</div>}
    <div style={end?{fontSize:37,color:'#ffffff',marginTop:25,fontWeight:700}:{position:'absolute',top:1310,left:92,right:96,borderTop:branded?'2px solid #73818d':'2px solid #292d35',paddingTop:24,fontSize:41,fontWeight:700,lineHeight:1.2}}>
      {shot.text}
    </div>
  </AbsoluteFill>;
}
function Film() {
  let start=0;
  return <AbsoluteFill>
    <Audio src={staticFile('brand60/mix.wav')}/>
    {shots.map((shot,index)=>{
      const from=start;
      start+=shot.seconds*30;
      return <Sequence key={index} from={from} durationInFrames={shot.seconds*30}><Scene index={index}/></Sequence>;
    })}
  </AbsoluteFill>;
}
registerRoot(()=><Composition id="BlackIntelliSense60" component={Film} width={1080} height={1920} fps={30} durationInFrames={1800}/>);
