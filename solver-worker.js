importScripts('solver.js');
self.onmessage=({data})=>{try{const {id,state,draw,limit}=data;const result=self.KlondikeSolver.solve(state,draw,Math.min(30000,Math.max(1,Number(limit)||30000)));self.postMessage({id,...result});}catch(e){self.postMessage({id:data.id,status:'error',message:String(e)});}};
