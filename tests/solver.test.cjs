const assert=require('node:assert/strict');const fs=require('node:fs');const {solve}=require('../solver.js');const suits=['♥','♦','♣','♠'],ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];const full=()=>suits.map(s=>ranks.map(r=>'card-'+s+'-'+r));function state(){return {stock:[],waste:[],foundations:full(),tableau:Array.from({length:7},()=>[]),faceUp:full().flat()};}
let count=0;function test(name,fn){fn();count++;console.log('PASS '+name);}
test('already won',()=>{assert.equal(solve(state()).moves.length,0);});
test('last king',()=>{const s=state();s.tableau[0].push(s.foundations[0].pop());assert.equal(solve(s).moves.length,1);});
for(const draw of [1,3])test('stock draw '+draw,()=>{const s=state();const k=s.foundations[0].pop();s.stock.push(k);s.faceUp=s.faceUp.filter(c=>c!==k);const r=solve(s,draw);assert.equal(r.status,'solved');assert.equal(r.moves[0].from,'stock');assert.equal(r.moves.length,2);});
test('limit is unknown',()=>{const s=state();s.tableau[0].push(s.foundations[0].pop());assert.equal(solve(s,1,1).status,'unknown');});
test('input immutable',()=>{const s=state();s.tableau[0].push(s.foundations[0].pop());const before=JSON.stringify(s);solve(s);assert.equal(JSON.stringify(s),before);});
test('application syntax',()=>{new Function(fs.readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0]);});
console.log(count+' tests passed');