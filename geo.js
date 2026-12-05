// Offline reverse geocoding: nearest town within 80 km. Data: GeoNames (CC BY 4.0) via all-the-cities.
let grid=null;const RN=new Intl.DisplayNames(['en'],{type:'region'});
const key=(a,o)=>Math.floor(a)+','+Math.floor(o);
function load(){grid=new Map();let all=require('all-the-cities');
 for(const c of all){if(c.population<5000)continue;const[lo,la]=c.loc.coordinates,k=key(la,lo);
  (grid.get(k)||grid.set(k,[]).get(k)).push([c.name,c.country,la,lo,c.population])}
 all=null}
const rad=d=>d*Math.PI/180;
function km(a,b,c,d){const x=rad(c-a),y=rad(d-b),h=Math.sin(x/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(y/2)**2;return 12742*Math.asin(Math.sqrt(h))}
function place(lat,lon){
 if(!(Math.abs(lat)<=90&&Math.abs(lon)<=180)||(lat===0&&lon===0))return null;
 if(!grid)load();let near=null,nd=80,big=null,bp=0;
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  let la=Math.floor(lat)+i,lo=Math.floor(lon)+j;if(lo<-180)lo+=360;if(lo>=180)lo-=360;
  for(const c of grid.get(la+','+lo)||[]){const d=km(lat,lon,c[2],c[3]);
   if(d<nd){nd=d;near=c}if(d<=25&&c[4]>bp){bp=c[4];big=c}}}
 const best=big||near;
 if(!best)return null;let cn;try{cn=RN.of(best[1])}catch{cn=best[1]}return best[0]+', '+cn}
module.exports={place};
