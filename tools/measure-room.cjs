'use strict';

// Dedicated child so client decoding and the test runner are not billed to
// the room. A local loopback test, not a capacity estimate for hosted nodes.
const {fork}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:wait}=require('node:timers/promises');
const WS=require('ws');

if(process.send){
  const server=require('../server.cjs').createFlightServer();
  server.listen(0,'127.0.0.1',()=>process.send(server.address().port));
  let baseline;
  process.on('message',message=>{
    if(message==='start')baseline=process.cpuUsage();
    else process.send({cpu:process.cpuUsage(baseline),rss:process.memoryUsage().rss});
  });
  process.on('disconnect',()=>process.exit());
}else{
  const server=fork(__filename);
  measure().catch(error=>{console.error(error);process.exitCode=1;})
    .finally(()=>server.kill());

  async function measure(){
    const [port]=await once(server,'message'),clients=[],gaps=[];
    let code='',rx=0,tx=0,frames=0,prev;
    for(let i=0;i<4;i++){
      const ws=new WS('ws://127.0.0.1:'+port+'/flight');
      clients.push(ws);
      await once(ws,'open');
      ws.send(JSON.stringify({type:'join',name:'Pilot '+i,code,v:1}));
      const [data]=await once(ws,'message');
      code=JSON.parse(data).code;
      if(!code)throw Error('Failed to join');
    }
    clients[0].on('message',data=>{
      rx+=data.length;
      const now=performance.now();
      if(prev)gaps.push(now-prev);
      prev=now;
      frames++;
    });
    server.send('start');
    const start=performance.now();
    let seq=0,last=start;
    while(last-start<30000){
      await wait(33);
      const now=performance.now(),dt=Math.min(.1,(now-last)/1000);
      last=now;
      seq++;
      for(let i=0;i<clients.length;i++){
        const command=JSON.stringify({type:'input',seq,dt,mask:i%2?5:1});
        if(clients[i].readyState!==WS.OPEN)throw Error('Pilot disconnected');
        clients[i].send(command);
        if(i===0)tx+=command.length;
      }
    }
    server.send('stop');
    const [{cpu,rss}]=await once(server,'message');
    const secs=(last-start)/1000;
    gaps.sort((a,b)=>a-b);
    console.log(JSON.stringify({seconds:secs,pilots:4,inputsEach:seq,
      snapshotsPerSecond:frames/secs,gapP95Ms:gaps[Math.floor(.95*gaps.length)],
      serverCorePercent:(cpu.user+cpu.system)/10000/secs,serverRssMiB:rss/1048576,
      downBytesPerSecond:rx/secs,upBytesPerSecond:tx/secs},null,2));
    clients.forEach(ws=>ws.close());
  }
}
