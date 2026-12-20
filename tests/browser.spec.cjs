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
test('real worker, IndexedDB and offline reload',async({page,context})=>{
 test.setTimeout(180000);await page.goto(base);
 await expect.poll(()=>page.evaluate(async()=>{return new Promise(resolve=>{const r=indexedDB.open('solitaire-deals',1);r.onerror=()=>resolve(0);r.onsuccess=()=>{const db=r.result;try{const q=db.transaction('state').objectStore('state').get('provider');q.onsuccess=()=>{resolve(q.result?.queue?.[1]?.length||0);db.close();};q.onerror=()=>{db.close();resolve(0);};}catch(e){db.close();resolve(0);}};});}),{timeout:120000,intervals:[1000,2000]}).toBeGreaterThan(0);
 await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),{timeout:30000}).toBe(true).catch(async()=>{await page.reload();expect(await page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);});
 await context.setOffline(true);await page.reload();await expect(page.locator('#board .card')).toHaveCount(52);await page.evaluate(()=>initGame());expect(await page.evaluate(()=>validSnapshot(snapshot()))).toBe(true);
});
