// One immutable forecast per match. The simulation never consumes random
// numbers for visuals. Guests can join at any snapshot without event history.
export const LIGHTS = ['gold','dusk','night','dawn','day'];
export const WEATHER = ['Dynamic','Clear','Storm','Fixed'];
export const climates = {
  valley: ['Rain','rain',0xb0d9ff,0x728ca9],
  grass: ['Windblown leaves','leaf',0xeec966,0xb8c696],
  summit: ['Snowfall','snow',0xffffff,0xc7dcfa],
  mesa: ['Sandstorm','dust',0xffc880,0xd69864],
  volcano: ['Rising embers','ember',0xff8b42,0xad6659],
  shrine: ['Sea squall','rain',0xb3faf5,0x65969f],
  court: ['Golden dust','dust',0xffdf8a,0xe5b86f]
};
export function forecastCode({seed,mood,weather}){
  return ((seed&65535)*LIGHTS.length+Math.max(0,LIGHTS.indexOf(mood)))*4+
    Math.max(0,WEATHER.indexOf(weather));
}
const smooth=x=>x*x*(3-2*x);
export function conditions(code,t){
  const mode=code%4, start=Math.floor(code/4)%LIGHTS.length;
  const seed=Math.floor(code/20);
  // Match the network codec's centisecond precision, including cinematic cuts.
  const time=Math.max(0,Math.round(t*100)/100);
  const phase=start+(mode===3?0:time/16);
  const i=Math.floor(phase)%LIGHTS.length, mix=smooth(phase%1);
  const from=LIGHTS[i],to=LIGHTS[(i+1)%LIGHTS.length];
  const night=from==='night'?1-mix:to==='night'?mix:0;
  const front=(time+seed%7)%28;
  const strength=mode===0?smooth(Math.max(0,Math.min(1,(front-2)/8,(26-front)/9))):mode===2?1:0;
  const wind=(.5+strength)*Math.sin(time*.31+seed%31);
  return {time,from,to,mix,night,strength,wind,seed};
}
