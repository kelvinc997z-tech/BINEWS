import React from 'react';
import {ThreeCanvas} from '@remotion/three';
import {useLoader} from '@react-three/fiber';
import {SRGBColorSpace, TextureLoader} from 'three';
import {AbsoluteFill,Audio,Composition,Easing,interpolate,registerRoot,Sequence,staticFile,useCurrentFrame} from 'remotion';

const scenes = [
  {duration:6, step:'OTC CRYPTO', title:['A trade is','only half the deal.'], note:'Price agreement and settlement are two separate steps.', labels:['CLIENT','OTC DESK']},
  {duration:6, step:'01 / QUOTE', title:['Lock the','trade terms.'], note:'Agree on price, size, and which asset each side delivers.', labels:['REQUEST','QUOTE']},
  {duration:7, step:'02 / SETTLEMENT ASSET', title:['Why use','stablecoins?'], note:'USDC and USD₮ are designed to track the U.S. dollar.', labels:['USDC','USD₮']},
  {duration:7, step:'03 / DELIVERY', title:['Each side','delivers.'], note:'Illustration: the buyer sends USDC and the desk delivers crypto.', labels:['BUYER','OTC DESK']},
  {duration:7, step:'04 / NETWORK', title:['Same token.','Right network.'], note:'Confirm the network, receiving address, and amount before sending.', labels:['AGREED NETWORK','RECEIVING WALLET']},
  {duration:8, step:'05 / RISK', title:['A stable price','has limits.'], note:'Depegging, issuer exposure, and settlement risk still matter.', labels:['TOKEN','COUNTERPARTY']},
  {duration:4, step:'', title:['Black','IntelliSense.'], note:'@blackintellisense', labels:[]},
] as const;

function Plate({x,color='#3c3f46'}:{x:number;color?:string}) {
  return <group position={[x,-.64,0]}>
    <mesh><boxGeometry args={[2.53,.22,2.3]}/><meshStandardMaterial color={color} roughness={.64}/></mesh>
    <mesh position={[0,.14,0]}><boxGeometry args={[2.28,.06,2.06]}/><meshStandardMaterial color="#777c87" roughness={.42}/></mesh>
  </group>;
}
function Coin({asset,x,y=.48,z=0,turn=0}:{asset:'usdc'|'usdt';x:number;y?:number;z?:number;turn?:number}) {
  const texture=useLoader(TextureLoader,staticFile('otc45/'+asset+'.png'));
  texture.colorSpace=SRGBColorSpace;
  return <group position={[x,y,z]} rotation={[0,turn,.07]}>
    <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.82,.82,.18,64]}/><meshStandardMaterial color="#bfc4ce" metalness={.52} roughness={.28}/></mesh>
    <mesh position={[0,0,.093]}><circleGeometry args={[.765,64]}/><meshBasicMaterial map={texture} transparent toneMapped={false}/></mesh>
  </group>;
}
function Block({x,y,z=0,turn=0,flat=false}:{x:number;y:number;z?:number;turn?:number;flat?:boolean}) {
  return <mesh position={[x,y,z]} rotation={[.06,turn,.06]}>
    <boxGeometry args={flat?[1.05,.13,1.35]:[.95,.95,.95]}/><meshStandardMaterial color="#e4e7ef" metalness={.35} roughness={.32}/>
  </mesh>;
}
function Stage({index,frame,length}:{index:number;frame:number;length:number}) {
  const p=interpolate(frame,[14,length-22],[0,1],{easing:Easing.inOut(Easing.cubic),extrapolateLeft:'clamp',extrapolateRight:'clamp'});
  const bob=Math.sin(frame/24)*.11;
  const tilt=Math.sin(frame/44)*.15;
  return <ThreeCanvas width={896} height={655} dpr={.62} camera={{position:[0,2.8,8.45],fov:39}}
      gl={{alpha:true,antialias:true}} onCreated={({camera})=>camera.lookAt(0,0,0)}>
    <ambientLight intensity={1.32}/><directionalLight position={[3,6,4]} intensity={3.2}/>
    <directionalLight position={[-3,2,-4]} intensity={1.7}/>
    <group rotation={[.035,-.22+tilt,0]}>
      <Plate x={-1.7}/><Plate x={1.7}/>
      <mesh position={[0,-.53,0]}><boxGeometry args={[.95,.08,.75]}/><meshStandardMaterial color="#727986"/></mesh>
      {index===0&&<><Block x={-1.7} y={.28+bob} turn={frame/115}/><Coin asset="usdc" x={1.7} y={.38-bob} turn={-.13+tilt}/></>}
      {index===1&&<><Block x={-1.7+3.4*p} y={-.13+.62*Math.sin(Math.PI*p)} turn={p*Math.PI} flat/><Block x={1.7} y={-.31} flat/></>}
      {index===2&&<><Coin asset="usdc" x={-1.7} y={.49+bob} turn={-.13+tilt}/><Coin asset="usdt" x={1.7} y={.49-bob} turn={.1-tilt}/></>}
      {index===3&&<><Coin asset="usdc" x={-1.7+3.4*p} z={.58} y={.34+.5*Math.sin(Math.PI*p)} turn={-.13+tilt}/><Block x={1.7-3.4*p} z={-.64} y={.08+.58*Math.sin(Math.PI*p)} turn={p*Math.PI}/></>}
      {index===4&&<><Coin asset="usdt" x={-1.7+3.4*p} y={.4+.35*Math.sin(Math.PI*p)} turn={.04+tilt}/><mesh position={[1.7,-.22,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.72,.065,16,56]}/><meshStandardMaterial color="#b9f5fa" emissive="#1a6c78" emissiveIntensity={p}/></mesh></>}
      {index===5&&<><Coin asset="usdc" x={-1.7} y={.5-.32*p} turn={tilt-.18*p}/><mesh position={[1.7,.38,0]} rotation={[.23*p,frame/115,.18]}><octahedronGeometry args={[.88]}/><meshStandardMaterial color="#f4f4f7" metalness={.26} roughness={.36}/></mesh></>}
    </group>
  </ThreeCanvas>;
}

function Beat({index}:{index:number}) {
  const frame=useCurrentFrame();
  const scene=scenes[index];
  const outro=index===scenes.length-1;
  const opacity=interpolate(frame,[0,11],[0,1],{extrapolateRight:'clamp'});
  return <AbsoluteFill style={{background:outro?'#0a0a0b':'#f4f4f1',color:outro?'#f4f4f1':'#0b0b0c',padding:outro?'0 105px':'195px 92px',fontFamily:'Arial,sans-serif',justifyContent:outro?'center':undefined}}>
    {!outro&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',paddingBottom:23,borderBottom:'2px solid #171719'}}>
      <span style={{fontWeight:900,fontSize:58,letterSpacing:'-.075em'}}>B.</span>
      <span style={{fontWeight:800,fontSize:24,letterSpacing:'.105em'}}>{scene.step}</span>
    </div>}
    <div style={{marginTop:outro?0:46,fontSize:outro?107:100,lineHeight:.94,fontWeight:900,letterSpacing:'-.068em',opacity}}>
      {scene.title.map(text=><div key={text}>{text}</div>)}
    </div>
    {!outro&&<div style={{position:'absolute',left:92,top:620,width:896,height:655,background:'radial-gradient(ellipse at 52% 30%, #353a43, #111215 74%)'}}>
      <Stage index={index} frame={frame} length={scene.duration*30}/>
      <div style={{position:'absolute',bottom:32,left:32,right:32,display:'flex',justifyContent:'space-between',fontSize:23,fontWeight:800,letterSpacing:'.064em',color:'#f4f4f1'}}>
        {scene.labels.map(label=><span key={label}>{label}</span>)}
      </div>
    </div>}
    <div style={outro?{marginTop:62,fontSize:37,color:'#c6c9d0'}:{position:'absolute',left:92,right:102,top:1330,borderTop:'2px solid #242427',paddingTop:26,fontSize:42,lineHeight:1.16,fontWeight:700}}>
      {scene.note}
    </div>
    {outro&&frame>=9&&<div style={{position:'absolute',left:105,top:1190,fontSize:34,color:'#c6c9d0'}}>Visit blackintellisense.com</div>}
  </AbsoluteFill>;
}

function Film() {
  let start=0;
  return <AbsoluteFill>
    <Audio src={staticFile('otc45/mix.wav')}/>
    {scenes.map((scene,index)=>{
      const from=start;
      start+=scene.duration*30;
      return <Sequence key={index} from={from} durationInFrames={scene.duration*30}><Beat index={index}/></Sequence>;
    })}
  </AbsoluteFill>;
}
registerRoot(()=><Composition id="OTCStablecoin45" component={Film} width={1080} height={1920} fps={30} durationInFrames={1350}/>);
