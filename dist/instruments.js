// Original art for a fictional aircraft, redrawn at 9 Hz in the live WebGL cockpit.
export function dashboard(ctx,live,f){
 const c=ctx
 const values=f?[f.ias*3.6/200,0,f.y/300,f.power,.5+f.r*2,((-f.rot/(2*Math.PI))%1+1)%1,.5+f.climb/20,f.throttle]:null
 const disc=(x,y,r,color)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()}
 function box(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
 function text(s,x,y,size,color='#e4dbc2'){
  c.font='bold '+size+'px monospace';c.fillStyle=color;c.textAlign='center';c.fillText(s,x,y)
 }
 function screw(x,y){
  disc(x,y,8,'#111719');disc(x,y-1,6,'#a29c89');box(x-4,y-2,8,2,'#272627')
 }
 const housing=c.createLinearGradient(0,0,0,512)
 for(const [n,col] of [[0,'#11161b'],[.05,'#454844'],[.68,'#414548'],[1,'#181d1c']])housing.addColorStop(n,col)
 box(0,0,1536,512,housing)
 const phosphor=live?'#d7ffb4':'#bbb7a1'
 for(let col=0;col<4;col++)for(let row=0;row<2;row++){
  const j=col+4*row
  c.save();c.translate(139+col*245,133+row*241)
  for(let i of [-1,1])for(let k of [-1,1])screw(i*96,k*93)
  disc(0,0,115,'#767568');disc(0,2,112,'#070a0b');disc(0,2,103,'#474c48');disc(0,0,99,live?'#152726':'#0c1517')
  if(j===1){
   c.save();c.beginPath();c.arc(0,0,85,0,Math.PI*2);c.clip()
   if(f){c.rotate(f.roll);c.translate(0,Math.max(-86,Math.min(86,f.tilt*200)))}
   box(-190,-195,380,195,live?'#417889':'#34464c')
   box(-190,0,380,195,live?'#935e40':'#674534')
   box(-85,-2,170,4,phosphor)
   for(let k=-3;k<=3;k++)box(-22,k*16,44,2,'#ece8d1')
   c.restore()
   box(-59,-5,44,9,'#ffab42');box(15,-5,44,9,'#ffab42')
  }else{
   for(let i=0;i<51;i++){
    c.save();c.rotate(-2.54+i*.1016)
    box(-1,-93,i%5?2:4,i%5?9:18,i>44?'#cc6236':phosphor)
    if(i%5===0){c.translate(0,-64);c.rotate(2.54-i*.1016)
     const mark=values?[i*4,0,i*6,i*2,i/5-5,Math.round(i*7.2),i*.4-10,i*2][j]:i/5
     text(mark,0,6,14,phosphor)}
    c.restore()
   }
   text(['AIR','','ALT','AUX','TURN','HDG','VAR','BUS'][j],0,41,16,phosphor)
   c.save();c.rotate(-2.5+(values?5*Math.max(0,Math.min(1,values[j])):live?[0,0,.69,2.74,2.51,1.92,2.54,3.1][j]:.03*j))
   box(-3,-82,6,107,'#ff8842');c.restore()
  }
  disc(0,0,12,'#9a988b');disc(0,0,8,'#141414')
  const reflection=c.createLinearGradient(-50,-85,10,47)
  reflection.addColorStop(0,'#e1fdff3b');reflection.addColorStop(.65,'#e1fdff0c');reflection.addColorStop(.66,'#e1fdff00')
  disc(0,0,98,reflection);c.restore()
 }
 box(1005,22,510,468,'#151b1c')
 for(let x of [1024,1496])for(let y of [42,470])screw(x,y)
 text('A U R O R A    /    S – 2',1260,76,26)
 box(1048,108,420,170,'#050708');box(1057,117,402,151,live?'#124035':'#1a2222')
 if(live){
  text(f?'S-2   /   '+Math.round(f.ias*3.6)+' KM/H':'BEACON   ·   01',1256,163,36,'#a8ffbf')
  for(let n=0;n<82;n++){let h=4+23*Math.sin(n*.217)**12+16*Math.cos(n*1.92)**8;box(1077+n*4.4,215-h,2,2*h,'#76e2a2')}
 }else text('NO  PWR',1256,207,34,'#465050')
 for(let i=0;i<5;i++){
  const x=1090+85*i
  text(['BUS','NAV','COM','AUX','SYS'][i],x,338,17)
  disc(x,389,24,'#080b0c');disc(x,389,16,live?(i===0||i===2?'#94ff8e':'#ef9232'):'#512b1e')
 }
 text('AF   09–27    •    AIRFIELD B',1260,465,16,'#b1ac95')
}
