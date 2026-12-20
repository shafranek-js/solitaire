const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0];
const storage=new Map();
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v))};
const document={getElementById:()=>({}),querySelectorAll:()=>[]};
const names=['randomDeal','snapshot','validSnapshot','restore','recordMove','finishMove','undoMove','redoMove','replayGame','saveGame','loadGame','getPileKeyAndArray','getPileArray','isValidTarget','getDraggableCards','moveCards','handleStockClick','vegasScore'];
function extract(name){const start=source.indexOf('function '+name+'(');if(start<0)throw Error(name);const end=source.indexOf('{',start);let depth=1,i=end+1;while(depth&&i<source.length){if(source[i]==='{')depth++;if(source[i]==='}')depth--;i++;}return source.slice(start,i);}
const harness=names.map(extract).join('\n')+String.raw`
const SUITS=['♥','♦','♣','♠'],RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
const deck=SUITS.flatMap(suit=>RANKS.map((rank,i)=>({id:'card-'+suit+'-'+rank,suit,rank,value:i+1,color:['♥','♦'].includes(suit)?'red':'black',isFaceUp:false,el:{classList:{add(){},remove(){}}}})));
let hintStateKey='',hintIndex=-1;let piles,undoStack=[],redoStack=[],moveCount=0,standardScore=0,won=false,drawMode=1,gameDrawMode=1,gameId='test',initialDeal,elapsedSeconds=0,isGameStarted=false,draggedCards=[],dragSourcePile=null,isDragging=false;
const SAVE_KEY='ss_game_v1';
function clearHint(){} function cancelSolver(){} function clearSelection(){} function calculateLayout(){} function updateHistoryUI(){} function playMoveSound(){} function updateTimerUI(){} function startTimer(){isGameStarted=true;} function stopTimer(){isGameStarted=false;} function checkWin(){won=piles.foundations.every(a=>a.length===13);} function logResult(){} function newGameId(){return 'replay';}
function renderAll(){piles.stock.forEach(c=>c.isFaceUp=false);piles.waste.forEach(c=>c.isFaceUp=true);piles.foundations.flat().forEach(c=>c.isFaceUp=true);}
function reset(){deck.forEach(c=>c.isFaceUp=false);piles={stock:deck.slice(),waste:[],foundations:[[],[],[],[]],tableau:Array.from({length:7},()=>[])};undoStack=[];redoStack=[];moveCount=0;standardScore=0;won=false;drawMode=1;initialDeal=snapshot();}
function take(id,target){const c=deck.find(c=>c.id===id);piles.stock.splice(piles.stock.indexOf(c),1);target.push(c);c.isFaceUp=true;return c;}
return {reset,take,restore,randomDeal,snapshot,validSnapshot,handleStockClick,undoMove,redoMove,replayGame,saveGame,loadGame,moveCards,getDraggableCards,isValidTarget,vegasScore,get piles(){return piles},set draw(v){drawMode=v},get draw(){return drawMode},set initial(v){initialDeal=v}};
`;
const g=new Function('localStorage','document','setTimeout',harness)(localStorage,document,()=>{});
let count=0;function test(name,fn){g.reset();fn();assert.equal(g.validSnapshot(g.snapshot()),true);count++;console.log('PASS '+name);}
test('52 unique cards',()=>{assert.equal(g.snapshot().stock.length,52);const bad=g.snapshot();bad.stock[1]=bad.stock[0];assert.equal(g.validSnapshot(bad),false);});
test('draw 1 undo redo replay',()=>{const before=g.snapshot();g.handleStockClick();const after=g.snapshot();assert.equal(after.waste.length,1);g.undoMove();assert.deepEqual(g.snapshot(),before);g.redoMove();assert.deepEqual(g.snapshot(),after);g.replayGame();assert.deepEqual(g.snapshot(),before);});
test('draw 3 and recycle',()=>{g.draw=3;for(let i=0;i<18;i++)g.handleStockClick();assert.equal(g.piles.waste.length,52);g.handleStockClick();assert.equal(g.piles.stock.length,52);assert.equal(g.piles.waste.length,0);});
test('foundation score and undo',()=>{const c=g.take('card-♥-A',g.piles.waste);g.moveCards([c],g.piles.waste,g.piles.foundations[0]);assert.equal(g.snapshot().score,10);assert.equal(g.vegasScore(),-47);g.undoMove();assert.equal(g.snapshot().score,0);g.redoMove();assert.equal(g.snapshot().score,10);});
test('reject invalid move',()=>{const c=g.take('card-♥-2',g.piles.waste);const before=g.snapshot();g.moveCards([c],g.piles.waste,g.piles.foundations[0]);assert.deepEqual(g.snapshot(),before);});
test('reject same color run',()=>{const a=g.take('card-♥-K',g.piles.tableau[0]);g.take('card-♦-Q',g.piles.tableau[0]);assert.equal(g.getDraggableCards(a),null);});
test('save restore draw and history',()=>{g.draw=3;g.handleStockClick();const before=g.snapshot();g.saveGame();g.reset();assert.equal(g.loadGame(),true);assert.equal(g.draw,3);assert.deepEqual(g.snapshot(),before);g.undoMove();assert.equal(g.piles.stock.length,52);});
console.log(count+' engine tests passed');
const workerSource=fs.readFileSync('deal-solver-worker.js','utf8');
const api=new Function('self',workerSource+'\nreturn {solve,decodeMoves};')({});
for(const draw of [1,3]){let solved=0;for(const seed of [1,2,6,9,10]){const r=api.solve(seed,draw,'fast');if(r.status!=='solved')continue;g.reset();g.draw=draw;let n=seed;g.restore(g.randomDeal(()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;}));const pile=id=>id==='waste'?g.piles.waste:id[0]==='t'?g.piles.tableau[+id[1]]:g.piles.foundations[+id[1]];for(const m of api.decodeMoves(r.moves)){const before=g.snapshot().moves;if(m.from==='stock')g.handleStockClick();else{const a=pile(m.from);g.moveCards(a.slice(m.index),a,pile(m.to));}assert.equal(g.snapshot().moves,before+1,'Rejected solver move '+JSON.stringify(m));assert.ok(g.validSnapshot(g.snapshot()));}assert.ok(g.piles.foundations.every(a=>a.length===13));solved++;}assert.ok(solved>0);console.log('PASS optimized solver engine replay Draw '+draw+': '+solved);}
