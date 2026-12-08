import React,{useEffect,useRef} from 'react';
// Procedural nebula and distant stardust; no decorative relationship lines.
export function GalaxyMesh({paused}){
 const ref=useRef(null);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas.getContext('2d'),backdrop=document.createElement('canvas');
  let frame,last=0,time=0,w=1,h=1,dpr=1;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function paintNebula(){
   backdrop.width=Math.ceil(w*dpr);backdrop.height=Math.ceil(h*dpr);
   const bg=backdrop.getContext('2d');bg.setTransform(dpr,0,0,dpr,0,0);
   let seed=7193;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
   const spine=u=>h*(.82-u*.64+Math.sin(u*7)*.065);
   bg.globalCompositeOperation='screen';
   for(let i=0;i<88;i++){
    const u=random(),x=u*w,y=spine(u)+(random()-.5)*h*.22;
    const r=Math.min(w,h)*(.065+random()*.12),pink=i%4===0;
    const glow=bg.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,pink?'rgba(174,72,192,.13)':'rgba(111,65,204,.17)');
    glow.addColorStop(.42,pink?'rgba(118,36,157,.075)':'rgba(72,40,158,.09)');
    glow.addColorStop(1,'rgba(43,19,79,0)');bg.fillStyle=glow;bg.fillRect(x-r,y-r,r*2,r*2);
   }
   // Fine clouds collect along the galactic belt instead of forming a wire mesh.
   for(let i=0;i<140;i++){
    const u=random(),x=u*w,y=spine(u)+(random()+random()-1)*h*.095;
    const r=Math.min(w,h)*(.014+random()*.044),cloud=bg.createRadialGradient(x,y,0,x,y,r);
    cloud.addColorStop(0,'rgba(202,154,242,.13)');cloud.addColorStop(.35,'rgba(144,92,219,.09)');cloud.addColorStop(1,'rgba(94,36,141,0)');
    bg.fillStyle=cloud;bg.fillRect(x-r,y-r,r*2,r*2);
   }
   bg.globalCompositeOperation='source-over';
   for(let i=0;i<24;i++){
    const u=i/23,x=u*w,y=spine(u)+Math.sin(u*13)*h*.018,r=Math.min(w,h)*(.035+random()*.04);
    const dust=bg.createRadialGradient(x,y,0,x,y,r);dust.addColorStop(0,'rgba(12,8,29,.2)');dust.addColorStop(1,'rgba(12,8,29,0)');bg.fillStyle=dust;bg.fillRect(x-r,y-r,2*r,2*r);
   }
   for(let i=0;i<1050;i++){
    const belt=i<820,u=random(),x=u*w,y=belt?spine(u)+(random()+random()-1)*h*.24:random()*h;
    const radius=.24+random()*(i%31===0?1.05:.54);
    bg.fillStyle=`rgba(${i%3===0?'228,192,255':'240,226,255'},${.16+random()*.49})`;
    bg.beginPath();bg.arc(x,y,radius,0,Math.PI*2);bg.fill();
   }
  }
  const observer=new ResizeObserver(([entry])=>{w=Math.max(1,entry.contentRect.width);h=Math.max(1,entry.contentRect.height);dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.ceil(w*dpr);canvas.height=Math.ceil(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);paintNebula();});observer.observe(canvas);
  function draw(now){
   if(now-last<50){frame=requestAnimationFrame(draw);return;}last=now;
   if(!paused&&!reduced&&!document.hidden)time+=.005;
   ctx.clearRect(0,0,w,h);ctx.save();
   ctx.translate(Math.sin(time*.35)*w*.008,Math.cos(time*.25)*h*.006);ctx.drawImage(backdrop,-w*.02,-h*.02,w*1.04,h*1.04);ctx.restore();
   for(let i=0;i<55;i++){
    const x=((i*179+51)%997)/997*w,y=((i*131+19)%751)/751*h;
    ctx.fillStyle=`rgba(229,202,255,${.12+(Math.sin(time+i)+1)*.12})`;ctx.beginPath();ctx.arc(x,y,.55,0,Math.PI*2);ctx.fill();
   }
   frame=requestAnimationFrame(draw);
  }
  frame=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(frame);observer.disconnect();};
 },[paused]);
 return <canvas ref={ref} className="rg-mesh" aria-hidden="true"/>;
}
