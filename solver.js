/* Pure Klondike search. Card IDs: card-♥-A etc. */
(function(root){
'use strict';
const ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const rank=c=>ranks.indexOf(c.slice(7))+1;
const suit=c=>c[5];
const red=c=>['♥','♦'].includes(suit(c));
const top=a=>a[a.length-1];
function solve(input,draw=1,limit=30000){
 const start={stock:input.stock.slice(),waste:input.waste.slice(),foundations:input.foundations.map(a=>a.slice()),tableau:input.tableau.map(a=>a.slice()),up:new Set(input.faceUp)};
 const key=s=>JSON.stringify([s.stock,s.waste,s.foundations.map(a=>a.join(',')).sort(),s.tableau.map(a=>a.join(',')).sort(),[...s.up].sort()]);
 const pile=(s,id)=>id==='stock'||id==='waste'?s[id]:s[id[0]==='f'?'foundations':'tableau'][Number(id.slice(1))];
 function next(s,m){const n={stock:s.stock.slice(),waste:s.waste.slice(),foundations:s.foundations.map(a=>a.slice()),tableau:s.tableau.map(a=>a.slice()),up:new Set(s.up)};
 if(m.from==='stock'){if(n.stock.length){for(let i=0;i<draw&&n.stock.length;i++){const c=n.stock.pop();n.waste.push(c);n.up.add(c);}}else{while(n.waste.length){const c=n.waste.pop();n.stock.push(c);n.up.delete(c);}}}
 else{const a=pile(n,m.from),b=pile(n,m.to);b.push(...a.splice(m.index));if(m.from[0]==='t'&&a.length)n.up.add(top(a));}return n;}
 function moves(s){const out=[];const sources=[['waste',s.waste],...s.tableau.map((a,i)=>['t'+i,a]),...s.foundations.map((a,i)=>['f'+i,a])];
 for(const [from,a] of sources){for(let i=0;i<a.length;i++){const c=a[i];if(!s.up.has(c)||(from[0]!=='t'&&i!==a.length-1))continue;
 if(from[0]!=='f'&&i===a.length-1){let empty=false;for(let j=0;j<4;j++){const b=s.foundations[j],t=top(b);if(!t){if(empty)continue;empty=true;}if(t?suit(t)===suit(c)&&rank(c)===rank(t)+1:rank(c)===1)out.push({from,to:'f'+j,index:i,score:80});}}
 let empty=false;for(let j=0;j<7;j++){const to='t'+j,b=s.tableau[j],t=top(b);if(to===from)continue;if(!t){if(empty)continue;empty=true;if(from[0]==='t'&&i===0)continue;}if(t?s.up.has(t)&&red(t)!==red(c)&&rank(t)===rank(c)+1:rank(c)===13)out.push({from,to,index:i,score:from[0]==='f'?-20:from==='waste'?65:i>0&&!s.up.has(a[i-1])?110:10});}
 }}
 if(s.stock.length||s.waste.length)out.push({from:'stock',score:25});return out.sort((a,b)=>b.score-a.score);}
 const seen=new Set(),stack=[{s:start,path:[]}];let visited=0,depthCut=false;
 while(stack.length&&visited<limit){const {s,path}=stack.pop(),k=key(s);if(seen.has(k))continue;seen.add(k);visited++;if(s.foundations.every(a=>a.length===13))return {status:'solved',moves:path,visited};if(path.length>=250){depthCut=true;continue;}const ms=moves(s);for(let i=ms.length-1;i>=0;i--){const m=ms[i];stack.push({s:next(s,m),path:[...path,m]});}}
 return {status:'unknown',visited,reason:stack.length||depthCut?'search-limit':'no-solution-found'};
}
root.KlondikeSolver={solve};
if(typeof module!=='undefined')module.exports=root.KlondikeSolver;
})(typeof self!=='undefined'?self:globalThis);
