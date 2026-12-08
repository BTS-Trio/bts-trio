import React,{useEffect,useRef} from 'react';
export function GalaxyMesh({paused}){
 const ref=useRef(null);
 useEffect(()=>{const canvas=ref.current,ctx=canvas.getContext('2d');let frame,previous=0,time=0,width=1,height=1;
  const resize=new ResizeObserver(entries=>{const box=entries[0].contentRect; width=box.width;height=box.height;const dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=width*dpr;canvas.height=height*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);});resize.observe(canvas);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(now){if(now-previous<32){frame=requestAnimationFrame(draw);return;}previous=now;if(!paused&&!reduced&&!document.hidden)time+=.008;
   ctx.clearRect(0,0,width,height);
   const halo=ctx.createRadialGradient(width*.55,height*.55,0,width*.55,height*.55,width*.65);halo.addColorStop(0,'#7d28e524');halo.addColorStop(1,'#1d102000');ctx.fillStyle=halo;ctx.fillRect(0,0,width,height);
   for(let band=0;band<3;band++){
    const rows=12,cols=46,points=[];
    for(let i=0;i<cols;i++){points[i]=[];for(let j=0;j<rows;j++){const u=i/(cols-1),v=j/(rows-1)-.5;
     const x=u*width*1.14-width*.07;
     const center=height*(.25+band*.24)+Math.sin(u*7+time*.38+band*1.7)*height*.12;
     const y=center+v*height*(.12+.13*Math.sin(u*6+time*.25+band)**2)+Math.cos(u*10+v*4+time*.35)*height*.025;
     points[i][j]={x,y};
    }}
    ctx.lineWidth=.7;
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const p=points[i][j];const opacity=.34+Math.sin(i*.31+j*.46+time)*.12;ctx.strokeStyle=`rgba(192,126,255,${opacity})`;ctx.beginPath();ctx.moveTo(p.x,p.y);if(i+1<cols)ctx.lineTo(points[i+1][j].x,points[i+1][j].y);if(j+1<rows)ctx.lineTo(points[i][j+1].x,points[i][j+1].y);if(i+1<cols&&j+1<rows&&(i+j)%2===0){ctx.moveTo(p.x,p.y);ctx.lineTo(points[i+1][j+1].x,points[i+1][j+1].y);}ctx.stroke();
     if((i+j*3+band)%7===0){ctx.fillStyle=`rgba(248,229,255,${.66+(Math.sin(i+j+time)+1)*.15})`;ctx.beginPath();ctx.arc(p.x,p.y,(i+j)%13===0?2.2:1.05,0,Math.PI*2);ctx.fill();if((i+j)%13===0){const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,19);glow.addColorStop(0,'#e8b7ff90');glow.addColorStop(.09,'#db9dff70');glow.addColorStop(.25,'#c664ff50');glow.addColorStop(.58,'#941cff38');glow.addColorStop(1,'#941cff00');ctx.save();ctx.globalCompositeOperation='screen';ctx.fillStyle=glow;ctx.fillRect(p.x-19,p.y-19,38,38);ctx.restore();}}
    }
   }
   ctx.save();ctx.globalCompositeOperation='screen';
   for(let k=0;k<18;k++){
    const u=(k*.137+time*.009)%1,band=k%3;
    const x=u*width*1.14-width*.07;
    const y=height*(.25+band*.24)+Math.sin(u*7+time*.38+band*1.7)*height*.12;
    const light=ctx.createRadialGradient(x,y,0,x,y,20);light.addColorStop(0,'#dca0ff65');light.addColorStop(.065,'#da9cff55');light.addColorStop(.22,'#c36bff45');light.addColorStop(.6,'#a631ff30');light.addColorStop(1,'#a631ff00');ctx.fillStyle=light;ctx.fillRect(x-20,y-20,40,40);
    ctx.strokeStyle='#cb8cfa50';ctx.lineWidth=.8;ctx.shadowColor='#c86bff';ctx.shadowBlur=5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+14,y-8);ctx.lineTo(x+30,y+6);ctx.stroke();ctx.shadowBlur=0;
   }ctx.restore();
   for(let i=0;i<140;i++){const x=((i*179+31)%997)/997*width,y=((i*131+13)%751)/751*height;ctx.fillStyle=`rgba(220,191,255,${.13+(Math.sin(i+time*.7)+1)*.14})`;ctx.beginPath();ctx.arc(x,y,i%17===0?1.3:.55,0,Math.PI*2);ctx.fill();}
   frame=requestAnimationFrame(draw);
  }frame=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(frame);resize.disconnect();};
 },[paused]);
 return <canvas ref={ref} className="rg-mesh" aria-hidden="true"/>;
}
