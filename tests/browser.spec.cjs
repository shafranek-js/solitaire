const {test,expect}=require('@playwright/test');
const base='http://127.0.0.1:8765/';
test('game, draw modes, undo and persistence',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(base);await expect(page.locator('#board .card')).toHaveCount(52);
 await page.evaluate(()=>handleStockClick());await expect(page.locator('#move-count')).toHaveText('1');
 await page.locator('#undo-btn').click();await expect(page.locator('#move-count')).toHaveText('0');
 await page.locator('#draw-mode').selectOption('3');await page.evaluate(()=>handleStockClick());
 expect(await page.evaluate(()=>snapshot().waste.length)).toBe(3);
 const before=await page.evaluate(()=>snapshot());await page.reload();expect(await page.evaluate(()=>snapshot())).toEqual(before);
 expect(errors).toEqual([]);
});
test('real worker, IndexedDB and offline reload',async({page,context,browserName})=>{
 test.setTimeout(180000);await page.goto(base);
 await expect.poll(()=>page.evaluate(async()=>{return new Promise(resolve=>{const r=indexedDB.open('solitaire-deals',1);r.onerror=()=>resolve(0);r.onsuccess=()=>{const db=r.result;try{const q=db.transaction('state').objectStore('state').get('provider');q.onsuccess=()=>{resolve(q.result?.queue?.[1]?.length||0);db.close();};q.onerror=()=>{db.close();resolve(0);};}catch(e){db.close();resolve(0);}};});}),{timeout:120000,intervals:[1000,2000]}).toBeGreaterThan(0);
 await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),{timeout:30000}).toBe(true).catch(async()=>{await page.reload();expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);});
 if(browserName==='webkit'){
 const {spawn}=require('node:child_process');const fs=require('node:fs');const pid=Number(fs.readFileSync('/tmp/solitaire-http.pid','utf8'));
 process.kill(pid,'SIGTERM');
 try{await expect.poll(async()=>{try{await fetch(base);return true;}catch{return false;}},{timeout:10000}).toBe(false);await page.reload();await expect(page.locator('#board .card')).toHaveCount(52);await page.evaluate(()=>initGame());expect(await page.evaluate(()=>validSnapshot(snapshot()))).toBe(true);}
 finally{const server=spawn('python3',['-m','http.server','8765'],{detached:true,stdio:'ignore'});server.unref();fs.writeFileSync('/tmp/solitaire-http.pid',String(server.pid));await expect.poll(async()=>{try{return (await fetch(base)).ok;}catch{return false;}},{timeout:10000}).toBe(true);}
 return;
 }await context.setOffline(true);try{await page.reload();await expect(page.locator('#board .card')).toHaveCount(52);await page.evaluate(()=>initGame());expect(await page.evaluate(()=>validSnapshot(snapshot()))).toBe(true);}finally{await context.setOffline(false);}
});

test('responsive board and keyboard hints',async({page})=>{
 await page.goto(base);
 for(const [width,height] of [[1920,1080],[1366,768],[768,1024],[390,844],[844,390]]){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>{calculateLayout();renderAll();});
  const bounds=await page.locator('#board').boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(-1);
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(width+1);
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(height+1);
 }
 await page.locator('body').click({position:{x:1,y:1}});
 await page.keyboard.press('Space');await expect(page.locator('#hint-message')).toContainText('Hint ');
});
test('repeated deals and responsiveness',async({page})=>{
 await page.goto(base);
 const result=await page.evaluate(()=>{const times=[],states=[];for(let i=0;i<20;i++){const t=performance.now();initGame();times.push(performance.now()-t);states.push(validSnapshot(snapshot()));}return {times,states};});
 expect(result.states.every(Boolean)).toBe(true);
 console.log('New Game latency ms:',JSON.stringify(result.times));
 expect(Math.max(...result.times)).toBeLessThan(1500);
});

test('animated auto finish completes a verified endgame',async({page})=>{
 await page.goto(base);await page.evaluate(()=>{const suits=['♥','♦','♣','♠'],ranks=['A','2','3','4','5','6','7','8','9','10','J','Q'];const foundations=suits.map(s=>ranks.map(r=>'card-'+s+'-'+r)),tableau=[...suits.map(s=>['card-'+s+'-K']),[],[],[]];restore({stock:[],waste:[],foundations,tableau,faceUp:[...foundations.flat(),...tableau.flat()],moves:0,score:0});});
 page.on('dialog',d=>d.accept());await expect(page.locator('#complete-btn')).toBeVisible();await page.locator('#complete-btn').click();await expect.poll(()=>page.evaluate(()=>snapshot().foundations.map(f=>f.length))).toEqual([13,13,13,13]);await expect(page.locator('#complete-btn')).toBeHidden();
});
