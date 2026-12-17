import React from 'react';
import {ThreeCanvas} from '@remotion/three';
import {AbsoluteFill, Audio, Composition, interpolate, registerRoot, Sequence, staticFile, useCurrentFrame} from 'remotion';

type ShotInfo = {text:string; frames:number; audio:string};
type Brief = {title:string; shots:ShotInfo[]};
const defaults:Brief = {title:'Black IntelliSense',shots:[{text:'Draft',frames:90,audio:'shot-0.mp3'}]};

function Shot({title, shot, index}:{title:string;shot:ShotInfo;index:number}) {
  const frame = useCurrentFrame();
  const turns = frame / 68;
  const x = interpolate(frame,[0,shot.frames-1],[-1.2,1.2],{extrapolateRight:'clamp'});
  return <AbsoluteFill style={{background:'#080809',color:'#f2f2f4',padding:'215px 100px',fontFamily:'Arial,sans-serif'}}>
    <Audio src={staticFile(shot.audio)}/>
    <div style={{fontSize:64,fontWeight:900,borderBottom:'2px solid #555',paddingBottom:24}}>B.</div>
    <h1 style={{margin:'55px 0 0',fontSize:title.length>40?64:86,lineHeight:1.04,letterSpacing:'-.055em',overflowWrap:'anywhere'}}>{title}</h1>
    <div style={{position:'absolute',left:100,top:650,width:880,height:570,background:'radial-gradient(ellipse at center, #303036, #111113)',border:'1px solid #3b3b41'}}>
      <ThreeCanvas width={880} height={570} dpr={.65} camera={{position:[0,3.2,9],fov:38}}
        onCreated={({camera})=>camera.lookAt(0,0,0)}>
        <ambientLight intensity={1.35}/><directionalLight position={[3,6,4]} intensity={3}/>
        <group rotation={[.06,-.24+Math.sin(turns)*.18,0]}>
          {[-1.7,1.7].map(side=><mesh key={side} position={[side,-.6,0]}><boxGeometry args={[2.65,.23,2.2]}/><meshStandardMaterial color="#56565b"/></mesh>)}
          <mesh position={[x,.14+Math.sin(frame/25)*.13,0]} rotation={[turns/2,turns,.22]}>
            {index%2===0?<boxGeometry args={[1.1,1.1,1.1]}/>:<octahedronGeometry args={[.8]}/>}
            <meshStandardMaterial color="#f2f2f4" metalness={.3} roughness={.32}/>
          </mesh>
        </group>
      </ThreeCanvas>
    </div>
    <div style={{position:'absolute',top:1270,left:100,right:100,borderTop:'2px solid #555',paddingTop:23,fontSize:shot.text.length>125?40:48,lineHeight:1.24,fontWeight:650,overflowWrap:'anywhere'}}>{shot.text}</div>
  </AbsoluteFill>;
}
function Reel({title,shots}:Brief) {
  let at = 0;
  return <AbsoluteFill>
    {shots.map((shot,index)=>{
      const start=at;
      at+=shot.frames;
      return <Sequence key={index} from={start} durationInFrames={shot.frames}><Shot title={title} shot={shot} index={index}/></Sequence>;
    })}
  </AbsoluteFill>;
}
registerRoot(()=><Composition id="ScheduledReel" component={Reel} width={1080} height={1920} fps={30}
  durationInFrames={90} defaultProps={defaults} calculateMetadata={({props})=>({durationInFrames:props.shots.reduce((frames,shot)=>frames+shot.frames,0)})}/>);
