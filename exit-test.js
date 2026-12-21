const {_electron}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path"),{spawn}=require("node:child_process"),{once}=require("node:events");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const exe=process.env.EXE, args=["--user-data-dir="+path.resolve("test-quit")];
 const sugar=await _electron.launch({executablePath:exe,args,timeout:30000});
 try {
 const p=await sugar.firstWindow();
 await p.waitForSelector("#hideWindow");
 const visible=()=>sugar.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible());
 const setup=spawn(path.resolve("setup.exe"),["/S","/WAITPID="+sugar.process().pid],{stdio:"ignore"});
 const done=once(setup,"exit");
 await sleep(2200);
 assert.equal(setup.exitCode,null);
 await sugar.evaluate(({BrowserWindow})=>{BrowserWindow.getAllWindows()[0].close()});
 await sleep(1000);
 assert.equal(await visible(),false);
 assert.equal(setup.exitCode,null);
 const other=spawn(exe,args,{stdio:"ignore"});
 for(let i=0;i<80 && !await visible();i++)await sleep(250);
 assert(await visible());
 console.log("Native close to tray and shortcut restore passed");
 await p.bringToFront();
 await p.waitForFunction(()=>document.hasFocus());
 assert.equal(setup.exitCode,null);
 const quit=once(sugar,"close");
 await p.keyboard.press("Control+q").catch(()=>{});
 await Promise.race([quit,require("node:timers/promises").setTimeout(15000,null,{ref:false}).then(()=>{throw Error("Quit timeout")})]);
 const [code]=await done;
 assert.equal(code,0);
 console.log("Installer waited for application exit and completed");
 }finally{await sugar.close().catch(()=>{});}
})().catch(e=>{console.error(e);process.exitCode=1});
