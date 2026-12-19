import React from 'react';
import {AbsoluteFill, Audio, Composition, Img, interpolate, registerRoot, spring, staticFile, useCurrentFrame} from 'remotion';

const scenes = [
  {title:'Stablecoin', detail:'What keeps it stable?', section:'Peg', end:7},
  {title:'One target.\nTwo issuers.', detail:'USDC and USDT both target US$1.', section:'Issuers', end:15},
  {title:'How the peg holds', detail:'Reserves and redemptions help keep the price near its target.', section:'Reserves', end:23},
  {title:'When the peg breaks', detail:'A depeg is when the market price moves away from its target.', section:'Depeg', end:31},
  {title:'Before you transfer', detail:'Check these three details on both sides.', section:'Transfer', end:40},
  {title:'Black IntelliSense.', detail:'Visit blackintellisense.com.', section:'', end:45},
];
const ink='#1d1d1f';
const purple='#6540d2';
const paper='#fff';
const border='#dedee7';
const card:React.CSSProperties={background:paper,border:'2px solid '+border,borderRadius:28,boxShadow:'0 14px 34px #1d1d3a13'};
const number:React.CSSProperties={fontVariantNumeric:'tabular-nums',fontWeight:750,letterSpacing:'-.05em'};

function Coin({code,rotation=0}:{code:'usdc'|'usdt';rotation?:number}) {
  return <div style={{width:150,height:150,borderRadius:'50%',position:'relative',background:'#d9d9e5',
    boxShadow:'10px 12px 0 #c5c5d4, 16px 23px 28px #19192d35',transform:'perspective(550px) rotateY('+rotation+'deg) rotateX(9deg)'}}>
    <Img src={staticFile('otc45/'+code+'.png')} style={{width:150,height:150,borderRadius:'50%'}}/>
  </div>;
}

function Content({index,frame}:{index:number;frame:number}) {
  const turn=21*Math.sin(frame/29);
  const reveal=spring({frame,fps:30,config:{damping:23,stiffness:105}});
  const rows=index===2?[['Reserves','Assets backing the token'],['Redemptions','Access and terms set by the issuer']]:
    [['Token','Symbol and contract address'],['Network','Must match on both sides'],['Recipient','Double-check the destination address']];
  if (index===0) return <div style={{...card,padding:'46px 52px',height:536}}>
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
      <span style={{fontSize:29,color:'#575762'}}>Target value</span><span style={{fontSize:26,color:purple}}>USD</span>
    </div>
    <div style={{...number,fontSize:154,margin:'26px 0 26px'}}>US$1<span style={{fontSize:88,color:'#747482'}}>.00</span></div>
    <div style={{borderTop:'2px solid '+border,paddingTop:31,display:'flex',gap:36}}>
      <Coin code="usdc" rotation={turn}/><Coin code="usdt" rotation={-turn}/>
    </div>
  </div>;
  if (index===1) return <div style={{display:'grid',gap:20}}>
    {(['usdc','usdt'] as const).map((code,i)=><div key={code} style={{...card,height:220,padding:30,display:'flex',alignItems:'center',gap:42}}>
      <Coin code={code} rotation={i===0?turn:-turn}/>
      <div><strong style={{fontSize:56,letterSpacing:'-.04em'}}>{code.toUpperCase()}</strong>
        <div style={{fontSize:30,marginTop:4,color:'#575762'}}>{i===0?'Circle':'Tether'}</div></div>
      <span style={{marginLeft:'auto',alignSelf:'flex-start',color:purple,fontSize:25}}>USD</span>
    </div>)}
  </div>;
  if (index===3) {
    const offset=interpolate(frame,[8,75,132],[0,1,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'});
    const current=1-.05*offset;
    return <div style={{...card,padding:32,height:496}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <strong style={{...number,fontSize:58}}>US${current.toFixed(2)}</strong><span style={{color:'#a6142b',fontSize:27}}>Illustrative</span>
      </div>
      <svg width="736" height="260" viewBox="0 0 736 260" style={{display:'block',marginTop:27,overflow:'visible'}}>
        <line x1="0" x2="736" y1="62" y2="62" stroke="#9e9eab" strokeWidth="3" strokeDasharray="9 11"/>
        <path d="M0 62 L92 61 L166 70 L234 65 L310 82 L378 113 L451 157 L530 173 L606 158 L736 171"
          fill="none" stroke="#ad243b" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round"
          pathLength="1" strokeDasharray="1" strokeDashoffset={1-offset}/>
      </svg>
      <span style={{fontSize:27,color:'#575762'}}>Dashed line · US$1 target</span>
    </div>;
  }
  return <div style={{...card,padding:'8px 28px'}}>
    {rows.map(([name,text],i)=><div key={name} style={{display:'flex',alignItems:'center',gap:28,minHeight:136,
      borderTop:i?'2px solid '+border:undefined,opacity:interpolate(frame,[i*9,i*9+16],[0,1],{extrapolateLeft:'clamp',extrapolateRight:'clamp'})}}>
      <div style={{width:65,height:65,borderRadius:15,display:'grid',placeItems:'center',background:'#ede7ff',color:purple,fontSize:33,fontWeight:700}}>{index===4?'✓':i+1}</div>
      <div style={{transform:'translateX('+((1-reveal)*24)+'px)'}}><strong style={{fontSize:35}}>{name}</strong>
        <div style={{fontSize:26,color:'#575762'}}>{text}</div></div>
    </div>)}
  </div>;
}

function Stablecoin({subtitles=[]}:{subtitles?:string[]}) {
  const frame=useCurrentFrame();
  const index=scenes.findIndex(scene=>frame<scene.end*30);
  const scene=scenes[index];
  const local=frame-(scenes[index-1]?.end??0)*30;
  const entry=spring({frame:local,fps:30,config:{damping:22,stiffness:100}});
  return <AbsoluteFill style={{background:index===5?'#0c0c0d':'#f2f2f7',color:index===5?'white':ink,
    fontFamily:'Inter, Arial, sans-serif'}}>
    {subtitles.length>0 && <Audio src={staticFile('stablecoin/mix.wav')}/>}
    {index===5 ? <div style={{position:'absolute',inset:'0 105px',display:'flex',flexDirection:'column',justifyContent:'center',opacity:entry}}>
      <strong style={{fontSize:116,lineHeight:1.02,letterSpacing:'-.07em'}}>Black<br/>IntelliSense.</strong>
      <p style={{color:'#fff',fontSize:39,marginTop:45}}>{scene.detail}</p>
      <small style={{color:'#e5e5e9',fontSize:24}}>© 2026 Black IntelliSense. All rights reserved.</small>
    </div> : <>
      <div style={{position:'absolute',top:136,left:70,right:110,height:105,display:'flex',alignItems:'center',
        justifyContent:'space-between',borderBottom:'2px solid '+border}}>
        <span style={{width:64,height:64,borderRadius:14,background:ink,color:'white',display:'grid',placeItems:'center',fontSize:37,fontWeight:800}}>B.</span>
        <span style={{fontSize:29,fontWeight:700}}>Black IntelliSense.</span>
      </div>
      <div style={{position:'absolute',top:273,left:70,right:110,display:'flex',gap:12}}>
        {scenes.slice(0,-1).map((item,i)=><div key={item.section} style={{borderRadius:13,padding:'12px 16px',fontSize:24,
          background:i===index?ink:'#e3e3ed',color:i===index?'white':ink}}>{item.section}</div>)}
      </div>
      <div style={{position:'absolute',left:70,right:110,top:380,transform:'translateY('+((1-entry)*28)+'px)',opacity:entry}}>
        <h1 style={{fontSize:index===2?84:98,whiteSpace:'pre-line',lineHeight:1.01,letterSpacing:'-.065em',margin:0}}>{scene.title}</h1>
        <p style={{fontSize:37,lineHeight:1.32,color:'#575762',margin:'26px 0 44px'}}>{scene.detail}</p>
        <Content index={index} frame={local}/>
      </div>
      {subtitles[index] && <div style={{position:'absolute',left:70,right:110,bottom:250,...card,padding:'24px 32px',
        fontSize:35,fontWeight:650,lineHeight:1.27,opacity:entry}}>{subtitles[index]}</div>}
    </>}
  </AbsoluteFill>;
}

registerRoot(()=> <Composition id="StablecoinDesk" component={Stablecoin} width={1080} height={1920}
  fps={30} durationInFrames={1350} defaultProps={{subtitles:[] as string[]}}/>);
