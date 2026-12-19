// Reusable first-person meshes, in metres. Created with the same builder as the airframe.
// Origin of each glove is the grip point. Palm faces -Z, fingers run up then curl away.
export function buildWorkshop({piece,box,plain,rod,beam,stone,color,sweep,face}){
 const {sin,cos,PI}=Math
 const steel=0x7c9095,light=0xb9ced1,rubber=0x171f22,iron=0x343d40,black=0x080f13,
  red=0xb9301d,amber=0xf5af43,ivory=0xdadbc6,blue=0x205b73,brass=0xb48045
 const part=draw=>piece(draw,{type:'foreground',gear:true})
 const pipe=(a,b,r,col,n=12,r2=r)=>beam(a,b,r,col,'white',n,r2)
 function line(points,r,c){for(let i=1;i<points.length;i++)rod(points[i-1],points[i],r,c)}
 const disc=(x,y,z,r,d,c,n=24)=>pipe([x,y,z],[x,y,z+d],r,c,n)
 function bolts(x,y,z,w,h,r=.004){
  for(const s of [-1,1])for(const t of [-1,1]){
   disc(x+s*w,y+t*h,z,r,.004,light,7)
   plain(x+s*w,y+t*h,z+.004,r*1.3,.001,.001,iron)
  }
 }
 function rounded(pts,r,col,n=9){
  sweep(pts,r.map(d=>typeof d==='number'?[d,d]:d),color(col),n,'white')
 }
 const arms=[-1,1].map(s=>{
  const leather=0x996a43,crease=0x382e26,edge=0xc89a60,pad=0x524235,fabric=0x30453e
  const palm=part(()=>{
   rounded([[0,-.105,.019],[0,-.076,.023],[0,-.038,.028],[0,.005,.031],[0,.035,.027],[0,.048,.018]],
    [[.037,.029],[.039,.032],[.045,.032],[.052,.034],[.05,.031],[.042,.018]],leather,14)
   // Soft raised knuckle pads, hand seams and the gusset of the thumb.
   for(let i=0;i<4;i++){
    const x=s*(i-1.5)*.0234,y=.027-Math.max(0,i-1)*.004
    stone(x,y,.052,.013,.016,.01,pad,'white',1)
    rod([x,y-.011,.059],[x,y+.009,.059],.0011,edge)
    if(i<3)rod([x+s*.011,y-.012,.061],[x+s*.009,-.028,.06],.0009,crease)
   }
   rounded([[-s*.027,-.043,.022],[-s*.048,-.018,.018],[-s*.061,-.002,.004],[-s*.061,.011,-.017],[-s*.052,.017,-.034],[-s*.045,.016,-.037]],
    [.021,.02,.018,.016,.014,.006],leather)
   line([[-s*.032,-.04,.047],[-s*.049,-.016,.037],[-s*.063,.004,.014],[-s*.061,.019,-.016]],.0017,edge)
   for(const a of [0,1,2])rod([-.028,-.041-a*.005,.054],[.029,-.04-a*.005,.055],.0014,crease)
   pipe([0,-.094,.019],[0,-.062,.022],.046,crease,15,.044)
   plain(.01*s,-.078,.063,.052,.022,.006,pad)
   plain(.013*s,-.078,.067,.029,.004,.001,edge)
  })
  const fingers=part(()=>{
   for(let i=0;i<4;i++){
    const x=s*(i-1.5)*.0236,k=[.94,1,.94,.76][i],y=-Math.max(0,i-1)*.004
    const p=[[x,y-.012,.004],[x,y+.012*k,.002],[x,y+.028*k,-.018],[x,y+.032*k,-.043],[x,y+.014*k,-.069],[x,y-.002,-.073],[x,y-.009,-.07]]
    rounded(p,[.012,.0128,.0121,.0117,.0112,.0102,.0058],leather,9)
    for(const a of [.01,.014])rod([x-.008,y+a*k,.012],[x+.008,y+a*k,.012],.0013,crease)
    rod([x-.009,y+.031*k,-.019],[x+.009,y+.031*k,-.019],.001,edge)
   }
  })
  const sleeve=part(()=>{
   rounded([[0,.02,0],[0,-.02,0],[0,-.047,0],[0,-.06,0],[0,-.08,0],[0,-.15,0],[0,-.24,0],[0,-.4,0],[0,-.55,0]],
    [.043,.05,.054,.046,.061,.066,.076,.086,.09],fabric,14)
   for(let i=0;i<4;i++)pipe([0,-i*.009,0],[0,-i*.009-.006,0],.051+i*.001,0x1f302f,14)
   for(let i=0;i<4;i++)pipe([0,-.082-i*.026,0],[0,-.096-i*.026,.003],.058+i*.003,fabric,15,.067+i*.003)
   if(s<0){
    pipe([0,-.018,0],[0,-.048,0],.057,rubber,16)
    disc(0,-.032,.05,.025,.006,steel);disc(0,-.032,.056,.021,.002,black)
    for(let i=0;i<12;i++)disc(.017*cos(i*PI/6),-.032+.017*sin(i*PI/6),.058,.0011,.001,ivory,5)
    rod([0,-.032,.06],[-.009,-.026,.06],.0016,ivory);rod([0,-.032,.06],[.005,-.046,.06],.0012,amber)
   }
  })
  return {palm,fingers,sleeve,s}
 })
 const tray=part(()=>{
  plain(0,0,-.088,.458,.325,.031,iron)
  plain(0,0,-.068,.356,.234,.02,black)
  for(const s of [-1,1]){
   box(s*.185,0,-.02,.026,.268,.133,steel,'tin')
   plain(s*.185,0,.048,.025,.274,.006,steel)
   bolts(s*.185,0,.05,.003,.119)
   line([[s*.137,.133,.003],[s*.194,.145,.025],[s*.224,.102,.025],[s*.24,.021,-.031]],.009,s<0?red:rubber)
  }
  plain(0,-.115,.008,.386,.02,.096,steel)
  bolts(0,0,-.071,.211,.144,.006)
 })
 const wires=[-1,1].map(s=>part(()=>{
  line([[s*.137,.133,.003],[s*.144,.117,.066],[s*.117,.093,.066]],.009,s<0?red:rubber)
  disc(s*.104,.087,.058,.019,.007,brass,12)
  disc(s*.104,.087,.065,.013,.003,steel,12)
 }))
 const battery=part(()=>{
  plain(0,0,-.032,.324,.192,.142,0x28333a)
  plain(0,.078,-.03,.333,.031,.154,iron)
  plain(0,.063,.046,.332,.008,.008,black)
  for(let i=-7;i<=7;i++)plain(.02*i,-.015,.042,.005,.14,.007,iron)
  for(const s of [-1,1]){
   plain(s*.104,.084,.041,.061,.042,.028,s===-1?red:black)
   disc(s*.104,.087,.055,.014,.011,brass,12)
   disc(s*.104,.087,.066,.008,.008,light,6)
   plain(s*.077,.087,.058,.012,.002,.002,ivory)
   if(s<0)plain(s*.077,.087,.058,.002,.012,.002,ivory)
  }
  plain(0,-.013,.048,.189,.085,.005,ivory)
  plain(0,.014,.052,.189,.023,.002,amber)
  for(let i=0;i<8;i++)plain(-.042+i*.014,-.021,.052,.006,.028,.002,iron)
  for(const s of [-1,1])plain(s*.148,-.005,.05,.018,.212,.018,0x505556)
 })
 const instrumentPanel=part(()=>{
  plain(0,0,-.025,.263,.245,.048,0x273232)
  disc(0,0,0,.102,.005,steel,40);disc(0,0,.005,.094,.003,black,40)
  bolts(0,0,.002,.111,.1,.006)
  for(const s of [-1,1])for(let i=0;i<9;i++)disc(s*.116,.019*i-.072,.001,.003,.002,rubber,7)
 })
 const dial=part(()=>{
  disc(0,0,-.066,.092,.083,iron,40);disc(0,0,.017,.088,.006,steel,40)
  disc(0,0,.023,.083,.009,rubber,40);disc(0,0,.032,.077,.002,0x0c191f,40)
  for(let j=0;j<50;j++){
   const a=j*PI/25,r=j%5?.066:.058
   rod([.073*sin(a),.073*cos(a),.036],[r*sin(a),r*cos(a),.036],j%5?.00086:.00175,j===0?amber:ivory)
  }
  rod([-.014,-.012,.037],[.046,.04,.037],.0021,ivory)
  rod([.011,-.009,.04],[-.028,.026,.04],.004,ivory);disc(0,0,.041,.007,.004,brass)
  plain(0,-.032,.037,.042,.014,.002,iron)
  for(let i=-2;i<3;i++)plain(i*.007,-.032,.039,.004,.009,.002,ivory)
 })
 const flange=part(()=>{
  box(-.204,0,-.038,.394,.28,.066,ivory,'paint')
  for(const y of [-.102,.102])plain(-.211,y,.001,.385,.018,.006,blue)
  for(let i=0;i<10;i++)disc(-.025,.025*i-.111,.003,.004,.003,steel,7)
  for(const s of [-1,1]){
   plain(.036,s*.078,-.024,.16,.052,.026,steel)
   disc(.036,s*.078,-.01,.012,.005,black)
  }
 })
 const wing=part(()=>{
  box(.185,0,-.018,.37,.277,.058,0xe1e3d8,'paint')
  for(const y of [-.102,.102])plain(.182,y,.014,.362,.018,.004,blue)
  plain(.359,0,-.012,.043,.277,.077,blue)
  for(let i=0;i<11;i++)disc(.329,.023*i-.116,.014,.003,.002,steel,7)
  for(const s of [-1,1]){
   disc(.036,s*.078,.014,.017,.003,iron)
   disc(.036,s*.078,.017,.011,.009,light,6)
  }
  stone(.372,.013,.012,.021,.041,.022,[.18,1.34,.63],'white',1)
 })
 const driver=part(()=>{
  disc(0,0,0,.018,.055,steel,12);disc(0,0,.055,.023,.013,light,16)
  disc(0,0,.068,.015,.007,rubber,12)
  pipe([0,0,.063],[.162,0,.063],.01,steel)
  pipe([.103,0,.063],[.225,0,.063],.02,rubber)
  for(let i=0;i<4;i++)pipe([.109+i*.029,0,.063],[.113+i*.029,0,.063],.021,amber)
 })
 const neck=part(()=>{
  disc(0,0,-.105,.135,.046,ivory,36)
  disc(0,0,-.059,.111,.01,blue,36)
  disc(0,0,-.049,.096,.018,light,36)
  disc(0,0,-.031,.071,.014,steel,36)
  disc(0,0,-.017,.063,.012,rubber,36)
  disc(0,0,-.005,.051,.005,black,36)
  for(let i=0;i<12;i++)disc(.084*sin(i*PI/6),.084*cos(i*PI/6),-.031,.004,.005,iron,7)
 })
 const cap=part(()=>{
  disc(0,0,0,.065,.026,iron);disc(0,0,.026,.061,.009,red)
  plain(0,0,.039,.097,.019,.022,steel);plain(0,.04,.035,.006,.02,.004,ivory)
  for(let i=0;i<24;i++)disc(.064*sin(i*PI/12),.064*cos(i*PI/12),0,.004,.022,rubber,6)
 })
 // Origin at the end of the spout, so rotation leaves it over the neck.
 const can=part(()=>{
  const c=0xb3341a
  line([[0,0,0],[.01,.065,0],[.063,.099,0],[.1,.095,0]],.016,steel)
  for(let i=0;i<6;i++)pipe([.01+i*.009,.065+i*.0056,0],[.013+i*.009,.067+i*.0056,0],.018,iron)
  pipe([.092,.103,0],[.115,.064,0],.028,brass)
  plain(.191,-.06,0,.211,.257,.136,c)
  for(const y of [-.181,.06])plain(.191,y,0,.217,.014,.143,0x84291c)
  for(const s of [-1,1])rod([.105,.095*s-.06,.067],[.277,-.095*s-.06,.067],.01,0x8e2716)
  plain(.191,-.06,.066,.063,.054,.019,c)
  plain(.191,-.06,.078,.034,.034,.003,amber)
  for(const z of [-.038,.038])line([[.147,.054,z],[.167,.119,z],[.266,.119,z],[.29,.044,z]],.012,c)
 })
 const stream=part(()=>pipe([0,0,0],[0,-.102,-.026],.007,0xffd483,9,.004))
 const yoke=part(()=>{
  disc(0,0,-.26,.023,.253,steel,16);disc(0,0,-.014,.042,.04,rubber,24)
  disc(0,0,.026,.03,.004,steel);disc(0,0,.03,.024,.004,blue)
  for(const s of [-1,1]){
   line([[0,0,0],[s*.132,-.053,0],[s*.173,-.038,0],[s*.18,.082,0]],.018,iron)
   pipe([s*.178,-.027,0],[s*.18,.085,0],.024,rubber)
   pipe([s*.18,.085,0],[s*.18,.093,0],.018,red)
  }
 })
 const throttle=part(()=>{
  pipe([0,0,0],[0,-.145,-.05],.011,steel)
  pipe([-.05,0,0],[.05,0,0],.026,red)
  for(let i=-3;i<=3;i++)pipe([i*.014,0,0],[i*.014+.003,0,0],.027,0x8b281d)
 })
 return {arms,tray,wires,battery,instrumentPanel,dial,flange,wing,driver,neck,cap,can,stream,yoke,throttle}
}
