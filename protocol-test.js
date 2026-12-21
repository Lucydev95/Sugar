const {_electron}=require("playwright"),assert=require("node:assert/strict"),path=require("node:path"),{spawn}=require("node:child_process");
const {pack}=require("./app/internet");
(async()=>{
 const executablePath=process.env.EXE||path.resolve("linux/electron");
 const url=pack({key:"12".repeat(32),relay:1},"sugar://localhost:47820/"+"AC".repeat(32)+"/"+"bc".repeat(32));
 const link="sugar://join/"+url.slice(-130);
 const args=[...(process.env.EXE?[]:["app"]),"--no-sandbox","--user-data-dir="+path.resolve("testprotocol"+process.pid),"--"];
 const app=await _electron.launch({executablePath,args:[...args,link],timeout:60000});
 try{
 const p=await app.firstWindow();p.setDefaultTimeout(28000);
 await p.waitForSelector("#url");
 assert.equal(await p.inputValue("#url"),link);
 assert(await p.isVisible("#home"));
 await p.click("#create");
 const second=spawn(executablePath,[...args,link],{stdio:"ignore"});
 try{await p.waitForSelector("#url");assert.equal(await p.inputValue("#url"),link)}finally{second.kill()}
 console.log("Cold and warm launch handled. Confirmation required.");
 await p.click("#create");await p.fill("#nickname","Host");await p.fill("#title","Test");await p.fill("#port","47881");await p.click("#start");await p.waitForSelector("#room");
 await p.click("#invite");assert(await p.isVisible("#copyInternet"));await p.click("#close");
 await p.click("#hideWindow");await p.waitForTimeout(300);assert(!await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()));
 const other=spawn(executablePath,[...args,link],{stdio:"ignore"});
 try{await p.getByText("Stay here",{exact:true}).click();assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()));assert(await p.isVisible("#room"))}finally{other.kill()}
 console.log("Host stays connected when dismissing a new invite");
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
